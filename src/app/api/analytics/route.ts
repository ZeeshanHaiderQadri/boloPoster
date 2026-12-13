import type { NextRequest } from 'next/server'
import { apiErrorResponse, jsonResponse } from '@/lib/api'
import { workspaceAnalytics } from '@/lib/analytics'
import { getWorkspaceUser } from '@/lib/workspace'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** The numbers of the workspace, read from the database. */
export async function GET(request: NextRequest) {
  try {
    const user = await getWorkspaceUser(request)
    const range = new URL(request.url).searchParams.get('range') ?? '30d'
    return jsonResponse({ analytics: await workspaceAnalytics(user.id, range) })
  } catch (error) {
    return apiErrorResponse(error)
  }
}
