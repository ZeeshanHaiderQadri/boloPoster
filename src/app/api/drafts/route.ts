import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { apiErrorResponse, jsonResponse, readJsonBody } from '@/lib/api'
import { listDrafts, saveDraft } from '@/lib/drafts'
import { getWorkspaceUser } from '@/lib/workspace'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const draftSchema = z
  .object({
    id: z.string().min(1).max(64).optional(),
    title: z.string().max(200).nullable().optional(),
    content: z.string().max(50_000).optional(),
    mode: z.enum(['post', 'text', 'image', 'html']).optional(),
    html: z.string().max(200_000).nullable().optional(),
    imageUrl: z.string().max(2048).nullable().optional(),
    tone: z.string().max(120).nullable().optional(),
    platforms: z.array(z.string().max(40)).max(20).optional(),
  })
  .strict()

export async function GET(request: NextRequest) {
  try {
    const user = await getWorkspaceUser(request)
    const drafts = await listDrafts(user.id)
    return jsonResponse({ drafts })
  } catch (error) {
    return apiErrorResponse(error)
  }
}

/** Saves a draft, either a new one or an update of an existing one. */
export async function POST(request: NextRequest) {
  try {
    const user = await getWorkspaceUser(request)
    const input = await readJsonBody(request, draftSchema)
    const draft = await saveDraft(user.id, input, input.id)
    return jsonResponse({ draft }, 201)
  } catch (error) {
    return apiErrorResponse(error)
  }
}
