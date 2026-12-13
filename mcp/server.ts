/**
 * Bolo Poster MCP server.
 *
 * Speaks the Model Context Protocol over stdio, so any MCP capable agent —
 * Claude Code, Cursor, Codex CLI, the AI Agents CLI — can list the connected
 * social accounts and publish or schedule posts through this workspace.
 *
 * Start it with `npm run mcp` and point the agent at that command.
 */
import { createInterface } from 'node:readline'
import { prisma } from '../lib/prisma'
import { callTool, tools } from './tools'

const SERVER_NAME = 'bolo-poster'
const SERVER_VERSION = '1.0.0'
const SUPPORTED_PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05']

interface JsonRpcRequest {
  jsonrpc: '2.0'
  id?: string | number | null
  method: string
  params?: Record<string, unknown>
}

function send(message: unknown): void {
  process.stdout.write(`${JSON.stringify(message)}\n`)
}

function reply(id: JsonRpcRequest['id'], result: unknown): void {
  if (id === undefined || id === null) return
  send({ jsonrpc: '2.0', id, result })
}

function replyError(id: JsonRpcRequest['id'], code: number, message: string): void {
  if (id === undefined || id === null) return
  send({ jsonrpc: '2.0', id, error: { code, message } })
}

async function handle(request: JsonRpcRequest): Promise<void> {
  switch (request.method) {
    case 'initialize': {
      const requested = request.params?.protocolVersion
      const protocolVersion =
        typeof requested === 'string' && SUPPORTED_PROTOCOLS.includes(requested)
          ? requested
          : SUPPORTED_PROTOCOLS[0]
      reply(request.id, {
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
      })
      return
    }
    case 'notifications/initialized':
    case 'notifications/cancelled':
      return
    case 'ping':
      reply(request.id, {})
      return
    case 'tools/list':
      reply(request.id, {
        tools: tools.map((tool) => ({
          name: tool.name,
          description: tool.description,
          inputSchema: tool.inputSchema,
        })),
      })
      return
    case 'tools/call': {
      const name = request.params?.name
      const args = (request.params?.arguments ?? {}) as Record<string, unknown>
      if (typeof name !== 'string') {
        replyError(request.id, -32602, 'A tool name is required')
        return
      }
      try {
        const result = await callTool(name, args)
        reply(request.id, {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        })
      } catch (error) {
        const message = error instanceof Error ? error.message : 'The tool call failed'
        reply(request.id, {
          content: [{ type: 'text', text: message }],
          isError: true,
        })
      }
      return
    }
    default:
      replyError(request.id, -32601, `Method not found: ${request.method}`)
  }
}

function main(): void {
  const reader = createInterface({ input: process.stdin as unknown as NodeJS.ReadableStream })

  let pending = 0

  reader.on('line', (line) => {
    const trimmed = line.trim()
    if (!trimmed) return

    let request: JsonRpcRequest
    try {
      request = JSON.parse(trimmed) as JsonRpcRequest
    } catch {
      replyError(null, -32700, 'Parse error')
      return
    }

    pending += 1
    void handle(request)
      .catch((error) => {
        replyError(request.id ?? null, -32603, error instanceof Error ? error.message : 'Internal error')
      })
      .finally(() => {
        pending -= 1
      })
  })

  reader.on('close', () => {
    // A tool call that is still running has to finish before the server goes
    // away, otherwise the client never gets its answer.
    const deadline = Date.now() + 10_000
    const wait = () => {
      if (pending === 0 || Date.now() > deadline) {
        void prisma.$disconnect().finally(() => process.exit(0))
        return
      }
      setTimeout(wait, 100)
    }
    wait()
  })
}

main()
