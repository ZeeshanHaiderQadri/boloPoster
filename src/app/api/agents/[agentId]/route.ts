import type { NextRequest } from 'next/server'
import { apiErrorResponse, jsonResponse } from '@/lib/api'
import { disconnectAgent, listAgentStatuses } from '@/lib/agents/store'
import { getWorkspaceUser } from '@/lib/workspace'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type RouteContext = { params: { agentId: string } }

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const user = await getWorkspaceUser(request)
    await disconnectAgent(user.id, context.params.agentId)
    const agents = await listAgentStatuses(user.id)
    return jsonResponse({ agents })
  } catch (error) {
    return apiErrorResponse(error)
  }
}
