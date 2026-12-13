import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { apiErrorResponse, jsonResponse, readJsonBody } from '@/lib/api'
import { connectAgent, listAgentStatuses } from '@/lib/agents/store'
import { getWorkspaceUser } from '@/lib/workspace'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const connectAgentSchema = z
  .object({
    agentId: z.string().min(1).max(64),
    label: z.string().trim().max(120).optional(),
    apiKey: z.string().trim().max(500).optional(),
    endpoint: z.string().trim().max(500).optional(),
  })
  .strict()

export async function GET(request: NextRequest) {
  try {
    const user = await getWorkspaceUser(request)
    const agents = await listAgentStatuses(user.id)
    return jsonResponse({ agents })
  } catch (error) {
    return apiErrorResponse(error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getWorkspaceUser(request)
    const input = await readJsonBody(request, connectAgentSchema)
    const connection = await connectAgent({
      userId: user.id,
      agentId: input.agentId,
      label: input.label,
      apiKey: input.apiKey,
      endpoint: input.endpoint,
    })
    const agents = await listAgentStatuses(user.id)
    return jsonResponse({ connection, agents }, 201)
  } catch (error) {
    return apiErrorResponse(error)
  }
}
