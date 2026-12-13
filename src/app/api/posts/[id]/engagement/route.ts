import type { NextRequest } from 'next/server'
import { apiErrorResponse, jsonResponse } from '@/lib/api'
import { refreshPost } from '@/lib/engagement'
import { getPost, toPostContract } from '@/lib/posts'
import { getWorkspaceUser } from '@/lib/workspace'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type RouteContext = { params: { id: string } }

/**
 * Reads the live numbers of a post from the platforms it went out to.
 *
 * One platform that refuses does not stop the others, so the answer carries
 * what each platform said.
 */
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const user = await getWorkspaceUser(request)
    const outcome = await refreshPost(context.params.id, user.id)
    const post = await getPost(context.params.id, user.id)

    return jsonResponse({
      post: toPostContract(post),
      refreshed: outcome.refreshed,
      failed: outcome.failed,
      deliveries: outcome.deliveries,
    })
  } catch (error) {
    return apiErrorResponse(error)
  }
}
