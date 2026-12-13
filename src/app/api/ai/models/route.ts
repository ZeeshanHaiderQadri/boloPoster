import type { NextRequest } from 'next/server'
import { apiErrorResponse, jsonResponse } from '@/lib/api'
import { getProviderContext } from '@/lib/ai/context'
import { listAiModels } from '@/lib/ai/providers'
import { getWorkspaceUser } from '@/lib/workspace'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** The models this workspace can actually use right now. */
export async function GET(request: NextRequest) {
  try {
    const user = await getWorkspaceUser(request)
    const context = await getProviderContext(user)
    const { models, providers } = await listAiModels(context)
    return jsonResponse({ models, providers })
  } catch (error) {
    return apiErrorResponse(error)
  }
}
