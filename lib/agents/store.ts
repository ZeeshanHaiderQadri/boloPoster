import { execFileSync } from 'node:child_process'
import { ApiError } from '../api'
import { prisma } from '../prisma'
import { AGENT_CATALOG, getAgent, type AgentDefinition } from './registry'

export type AgentAvailability = 'ready' | 'missing' | 'connected' | 'not_supported'

export interface AgentStatus {
  agentId: string
  name: string
  kind: string
  requirement: string
  docs?: string
  availability: AgentAvailability
  connected: boolean
  connectionId: string | null
  label: string | null
  lastUsedAt: string | null
  /** Whether a credential is stored. The credential itself is never returned. */
  hasCredential: boolean
}

function commandExists(command: string): boolean {
  try {
    const locator = process.platform === 'win32' ? 'where' : 'which'
    execFileSync(locator, [command], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

/**
 * Whether the machine can already reach the agent. API key agents need their
 * variable, command line agents need their executable, MCP agents need the
 * server this project ships.
 */
export function probeAgent(definition: AgentDefinition): boolean {
  if (definition.kind === 'api-key') {
    return Boolean(definition.envVar && process.env[definition.envVar]?.trim())
  }
  if (definition.kind === 'cli') {
    return definition.command ? commandExists(definition.command) : false
  }
  if (definition.kind === 'mcp') {
    return true
  }
  return false
}

export async function listAgentStatuses(userId: string): Promise<AgentStatus[]> {
  const connections = await prisma.agentConnection.findMany({
    where: { userId },
    select: {
      id: true,
      agentId: true,
      label: true,
      status: true,
      lastUsedAt: true,
      config: true,
    },
  })
  const byAgent = new Map(connections.map((connection) => [connection.agentId, connection]))

  return AGENT_CATALOG.map((definition) => {
    const connection = byAgent.get(definition.id)
    const available = probeAgent(definition)
    const connected = connection?.status === 'CONNECTED'

    let availability: AgentAvailability
    if (connected) availability = 'connected'
    else if (available) availability = 'ready'
    else if (definition.kind === 'oauth') availability = 'not_supported'
    else availability = 'missing'

    return {
      agentId: definition.id,
      name: definition.name,
      kind: definition.kind,
      requirement: definition.requirement,
      docs: definition.docs,
      availability,
      connected,
      connectionId: connection?.id ?? null,
      label: connection?.label ?? null,
      lastUsedAt: connection?.lastUsedAt ? connection.lastUsedAt.toISOString() : null,
      hasCredential: readConfig(connection?.config).hasCredential,
    }
  })
}

function readConfig(config: string | undefined): { hasCredential: boolean } {
  if (!config) return { hasCredential: false }
  try {
    const parsed: unknown = JSON.parse(config)
    if (!parsed || typeof parsed !== 'object') return { hasCredential: false }
    const record = parsed as Record<string, unknown>
    return {
      hasCredential:
        typeof record.apiKey === 'string' && record.apiKey.length > 0 ||
        typeof record.endpoint === 'string' && record.endpoint.length > 0,
    }
  } catch {
    return { hasCredential: false }
  }
}

export interface ConnectAgentInput {
  userId: string
  agentId: string
  label?: string
  apiKey?: string
  endpoint?: string
}

export async function connectAgent(input: ConnectAgentInput) {
  const definition = getAgent(input.agentId)
  if (!definition) throw new ApiError('Unknown agent', 400)

  if (definition.kind === 'api-key' && !input.apiKey?.trim() && !process.env[definition.envVar ?? '']?.trim()) {
    throw new ApiError(`${definition.name} needs an API key`, 400)
  }
  if (definition.kind === 'mcp' && !input.endpoint?.trim()) {
    throw new ApiError(`${definition.name} needs the address of the MCP server`, 400)
  }

  const config: Record<string, string> = {}
  if (input.apiKey?.trim()) config.apiKey = input.apiKey.trim()
  if (input.endpoint?.trim()) config.endpoint = input.endpoint.trim()

  const connection = await prisma.agentConnection.upsert({
    where: { userId_agentId: { userId: input.userId, agentId: definition.id } },
    update: {
      label: input.label?.trim() || null,
      kind: definition.kind,
      status: 'CONNECTED',
      config: JSON.stringify(config),
    },
    create: {
      userId: input.userId,
      agentId: definition.id,
      label: input.label?.trim() || null,
      kind: definition.kind,
      status: 'CONNECTED',
      config: JSON.stringify(config),
    },
    select: { id: true, agentId: true, label: true, status: true, createdAt: true },
  })

  return connection
}

export async function disconnectAgent(userId: string, agentId: string): Promise<void> {
  const result = await prisma.agentConnection.deleteMany({ where: { userId, agentId } })
  if (result.count === 0) throw new ApiError('Agent connection not found', 404)
}

/** Records that an agent used the workspace, used by the MCP server. */
export async function touchAgentConnection(userId: string, agentId: string): Promise<void> {
  await prisma.agentConnection.updateMany({
    where: { userId, agentId },
    data: { lastUsedAt: new Date() },
  })
}
