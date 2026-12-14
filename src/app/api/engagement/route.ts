import type { NextRequest } from 'next/server'
import { apiErrorResponse, jsonResponse } from '@/lib/api'
import { refreshWorkspace, summary } from '@/lib/engagement'
import { getWorkspaceUser } from '@/lib/workspace'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** The live numbers of the workspace, as they were read from the platforms. */
export async function GET(request: NextRequest) {
  try {
    const user = await getWorkspaceUser(request)
    return jsonResponse({ engagement: await summary(user.id) })
  } catch (error) {
    return apiErrorResponse(error)
  }
}

/**
 * Reads the numbers of every published post again.
 *
 * The platforms are asked one after the other, so a slow platform does not
 * hold up the others.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getWorkspaceUser(request)
    const outcome = await refreshWorkspace(user.id)
    return jsonResponse({ ...outcome, engagement: await summary(user.id) })
  } catch (error) {
    return apiErrorResponse(error)
  }
}
