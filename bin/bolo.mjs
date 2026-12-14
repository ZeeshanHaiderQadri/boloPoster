#!/usr/bin/env node
/**
 * Bolo Poster command line client.
 *
 * Lets an agent that can run a command drive the workspace without speaking
 * the Model Context Protocol:
 *
 *   bolo accounts
 *   bolo posts --limit 10
 *   bolo create --text "Launch day" --accounts abc123 --schedule 2026-01-31T09:00:00Z
 *   bolo publish <post-id>
 *   bolo schedule <post-id> 2026-01-31T09:00:00Z
 *   bolo engagement [post-id]
 *   bolo mcp
 */
const BASE_URL = (
  process.env.BOLO_URL ||
  process.env.APP_URL ||
  'http://localhost:3000'
).replace(/\/$/, '')

function readOption(name) {
  const index = process.argv.indexOf(`--${name}`)
  if (index === -1) return undefined
  return process.argv[index + 1]
}

function fail(message) {
  console.error(`bolo: ${message}`)
  process.exit(1)
}

async function request(path, options = {}) {
  let response
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers ?? {}) },
    })
  } catch {
    fail(`could not reach Bolo Poster at ${BASE_URL}. Is the app running?`)
  }

  const text = await response.text()
  let payload
  try {
    payload = text ? JSON.parse(text) : null
  } catch {
    payload = text
  }

  if (!response.ok) {
    fail(payload?.error || `request failed with status ${response.status}`)
  }
  return payload
}

function print(value) {
  console.log(JSON.stringify(value, null, 2))
}

async function main() {
  const [command, ...rest] = process.argv.slice(2)

  switch (command) {
    case undefined:
    case 'help':
      console.log(
        [
          'Usage: bolo <command>',
          '',
          '  accounts                       list connected social accounts',
          '  posts [--limit N]              list recent posts',
          '  create --text T --accounts IDS [--media URL] [--schedule ISO]',
          '  publish <post-id>              publish a post now',
          '  schedule <post-id> <ISO>       schedule a post',
          '  engagement [post-id]           read the live numbers of the platforms',
          '  agents                         list connected agents',
          '  mcp                            print the MCP server command',
        ].join('\n'),
      )
      return

    case 'accounts': {
      const payload = await request('/api/oauth/accounts')
      print(payload.accounts)
      return
    }

    case 'agents': {
      const payload = await request('/api/agents')
      print(payload.agents)
      return
    }

    case 'posts': {
      const limit = readOption('limit')
      const payload = await request('/api/posts')
      print(limit ? payload.posts.slice(0, Number(limit)) : payload.posts)
      return
    }

    case 'create': {
      const text = readOption('text')
      const accounts = readOption('accounts')
      if (!text || !accounts) fail('create needs --text and --accounts')
      const media = readOption('media')
      const schedule = readOption('schedule')
      const payload = await request('/api/posts', {
        method: 'POST',
        body: JSON.stringify({
          content: text,
          accountIds: accounts.split(',').map((id) => id.trim()).filter(Boolean),
          mediaUrls: media ? [media] : [],
          scheduledAt: schedule ?? null,
        }),
      })
      print(payload.post)
      return
    }

    case 'publish': {
      const postId = rest[0] || readOption('post')
      if (!postId) fail('publish needs a post id')
      const payload = await request(`/api/posts/${postId}/publish`, { method: 'POST' })
      print(payload)
      return
    }

    case 'schedule': {
      const postId = rest[0]
      const when = rest[1]
      if (!postId || !when) fail('schedule needs a post id and an ISO timestamp')
      const payload = await request(`/api/posts/${postId}/schedule`, {
        method: 'POST',
        body: JSON.stringify({ scheduledAt: new Date(when).toISOString() }),
      })
      print(payload.post)
      return
    }

    case 'engagement': {
      const postId = rest[0]
      const payload = postId
        ? await request(`/api/posts/${postId}/engagement`, { method: 'POST' })
        : await request('/api/engagement', { method: 'POST' })
      print(payload)
      return
    }

    case 'mcp': {
      console.log('Add this to the MCP client configuration:')
      console.log('')
      console.log(JSON.stringify({
        mcpServers: {
          'bolo-poster': {
            command: 'npm',
            args: ['run', '--silent', 'mcp'],
            cwd: process.cwd(),
          },
        },
      }, null, 2))
      return
    }

    default:
      fail(`unknown command: ${command}`)
  }
}

void main()
