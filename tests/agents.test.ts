import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import path from 'node:path'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { AGENT_CATALOG, AGENT_IDS, getAgent } from '../lib/agents/registry'
import { probeAgent } from '../lib/agents/store'
import { tools } from '../mcp/tools'

const PROJECT_ROOT = path.resolve(import.meta.dirname, '..')

describe('agent registry', () => {
  it('covers the agents the workspace supports', () => {
    for (const agentId of [
      'claude-code',
      'claude-desktop',
      'cursor',
      'codex',
      'ai-agents-cli',
      'chatgpt',
      'claude',
      'gemini',
      'grok',
      'deepseek',
      'kimi-k3',
      'mcp-server',
      'muse',
      'manus',
      'hermes',
      'openclaw',
      'nanoclaw',
      'paperclip',
    ]) {
      assert.ok(AGENT_IDS.includes(agentId), `${agentId} is missing from the registry`)
    }
  })

  it('gives every agent a kind and a requirement', () => {
    for (const agent of AGENT_CATALOG) {
      assert.ok(agent.kind, `${agent.id} has no kind`)
      assert.ok(agent.requirement.length > 0, `${agent.id} has no requirement`)
      if (agent.kind === 'api-key') assert.ok(agent.envVar, `${agent.id} has no credential variable`)
      if (agent.kind === 'cli') assert.ok(agent.command, `${agent.id} has no command`)
    }
  })

  it('never repeats an agent id', () => {
    assert.equal(new Set(AGENT_IDS).size, AGENT_IDS.length)
  })

  it('detects a credential only when the variable is set', () => {
    const definition = getAgent('claude')!
    const previous = process.env.ANTHROPIC_API_KEY
    delete process.env.ANTHROPIC_API_KEY
    assert.equal(probeAgent(definition), false)
    process.env.ANTHROPIC_API_KEY = 'sk-test'
    assert.equal(probeAgent(definition), true)
    if (previous === undefined) delete process.env.ANTHROPIC_API_KEY
    else process.env.ANTHROPIC_API_KEY = previous
  })
})

describe('mcp tools', () => {
  it('exposes the social tools of the workspace', () => {
    const names = tools.map((tool) => tool.name)
    for (const name of [
      'social_list_accounts',
      'social_list_posts',
      'social_create_post',
      'social_post_now',
      'social_schedule_post',
      'social_list_schedules',
    ]) {
      assert.ok(names.includes(name), `${name} is not exposed`)
    }
  })

  it('describes every tool with an object schema', () => {
    for (const tool of tools) {
      assert.ok(tool.description.length > 0, `${tool.name} has no description`)
      assert.equal((tool.inputSchema as { type?: string }).type, 'object', `${tool.name} has no object schema`)
    }
  })

  it('requires the arguments a tool cannot work without', () => {
    const create = tools.find((tool) => tool.name === 'social_create_post')!
    const required = (create.inputSchema as { required?: string[] }).required ?? []
    assert.ok(required.includes('content'))
    assert.ok(required.includes('account_ids'))
  })
})

describe('mcp server', () => {
  let child: ReturnType<typeof spawn> | null = null

  afterEach(() => {
    if (child) {
      child.kill()
      child = null
    }
  })

  it('answers initialize and tools/list over stdio', async () => {
    child = spawn('npx', ['tsx', 'mcp/server.ts'], {
      cwd: PROJECT_ROOT,
      stdio: ['pipe', 'pipe', 'pipe'],
    })

    const messages: Record<string, unknown>[] = []
    let buffer = ''
    child.stdout?.on('data', (chunk: Buffer) => {
      buffer += chunk.toString('utf8')
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        if (line.trim()) messages.push(JSON.parse(line))
      }
    })

    const send = (message: Record<string, unknown>) => {
      child!.stdin?.write(`${JSON.stringify(message)}\n`)
    }

    send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } })
    await new Promise((resolve) => setTimeout(resolve, 2500))
    send({ jsonrpc: '2.0', method: 'notifications/initialized' })
    send({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
    await new Promise((resolve) => setTimeout(resolve, 2500))

    const initialize = messages.find((message) => message.id === 1) as { result?: { protocolVersion?: string; serverInfo?: { name?: string } } } | undefined
    assert.equal(initialize?.result?.protocolVersion, '2025-06-18')
    assert.equal(initialize?.result?.serverInfo?.name, 'bolo-poster')

    const list = messages.find((message) => message.id === 2) as { result?: { tools?: { name: string }[] } } | undefined
    const names = list?.result?.tools?.map((tool) => tool.name) ?? []
    assert.ok(names.includes('social_list_accounts'))
    assert.ok(names.includes('social_post_now'))
  })
})
