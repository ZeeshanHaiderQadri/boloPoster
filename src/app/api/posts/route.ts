import type { NextRequest } from 'next/server'
import { apiErrorResponse, jsonResponse, readJsonBody } from '@/lib/api'
import { createPost, createPostSchema, listPosts, toPostContract } from '@/lib/posts'
import { getWorkspaceUser } from '@/lib/workspace'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  try {
    const user = await getWorkspaceUser(request)
    const posts = await listPosts(user.id)
    return jsonResponse({ posts: posts.map(toPostContract) })
  } catch (error) {
    return apiErrorResponse(error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getWorkspaceUser(request)
    const input = await readJsonBody(request, createPostSchema)

    const post = await createPost({
      userId: user.id,
      content: input.content,
      mediaUrls: input.mediaUrls,
      accountIds: input.accountIds,
      scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : null,
      projectId: input.projectId ?? null,
    })

    return jsonResponse({ post: toPostContract(post) }, 201)
  } catch (error) {
    return apiErrorResponse(error)
  }
}
