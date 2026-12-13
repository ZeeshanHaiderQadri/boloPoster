import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { apiErrorResponse, jsonResponse, readJsonBody } from '@/lib/api'
import { deleteDraft, saveDraft } from '@/lib/drafts'
import { getWorkspaceUser } from '@/lib/workspace'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type RouteContext = { params: { id: string } }

const draftSchema = z
  .object({
    title: z.string().max(200).nullable().optional(),
    content: z.string().max(50_000).optional(),
    mode: z.enum(['post', 'text', 'image', 'html']).optional(),
    html: z.string().max(200_000).nullable().optional(),
    imageUrl: z.string().max(2048).nullable().optional(),
    tone: z.string().max(120).nullable().optional(),
    platforms: z.array(z.string().max(40)).max(20).optional(),
  })
  .strict()

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const user = await getWorkspaceUser(request)
    const input = await readJsonBody(request, draftSchema)
    const draft = await saveDraft(user.id, input, context.params.id)
    return jsonResponse({ draft })
  } catch (error) {
    return apiErrorResponse(error)
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const user = await getWorkspaceUser(request)
    await deleteDraft(user.id, context.params.id)
    return jsonResponse({ id: context.params.id })
  } catch (error) {
    return apiErrorResponse(error)
  }
}
