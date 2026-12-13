import type { NextRequest } from 'next/server'
import { apiErrorResponse, jsonResponse } from '@/lib/api'
import { getPost, publishPost, toPostContract } from '@/lib/posts'
import { getWorkspaceUser } from '@/lib/workspace'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type RouteContext = { params: { id: string } }

/** Publishes a post to every account it was addressed to. */
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const user = await getWorkspaceUser(request)
    const outcome = await publishPost(context.params.id, user.id)

    const post = await getPost(context.params.id, user.id)
    return jsonResponse({
      post: toPostContract(post),
      published: outcome.published,
      failed: outcome.failed,
      deliveries: outcome.deliveries,
    })
  } catch (error) {
    return apiErrorResponse(error)
  }
}
