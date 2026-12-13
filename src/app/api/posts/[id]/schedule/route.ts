import type { NextRequest } from 'next/server'
import { apiErrorResponse, jsonResponse, readJsonBody } from '@/lib/api'
import { schedulePost, schedulePostSchema, toPostContract } from '@/lib/posts'
import { getWorkspaceUser } from '@/lib/workspace'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type RouteContext = { params: { id: string } }

/** Schedules a post for a later moment. */
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const user = await getWorkspaceUser(request)
    const input = await readJsonBody(request, schedulePostSchema)
    const post = await schedulePost(context.params.id, user.id, new Date(input.scheduledAt))
    return jsonResponse({ post: toPostContract(post) })
  } catch (error) {
    return apiErrorResponse(error)
  }
}
