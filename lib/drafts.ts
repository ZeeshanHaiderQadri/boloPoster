import { ApiError } from './api'
import { prisma } from './prisma'
import { decodeStringArray, encodeStringArray } from './validation'

export type DraftMode = 'post' | 'text' | 'image' | 'html'

export interface DraftContract {
  id: string
  title: string | null
  content: string
  mode: DraftMode
  html: string | null
  imageUrl: string | null
  tone: string | null
  platforms: string[]
  createdAt: string
  updatedAt: string
}

const MODES: DraftMode[] = ['post', 'text', 'image', 'html']

export function toDraftContract(draft: {
  id: string
  title: string | null
  content: string
  mode: string
  html: string | null
  imageUrl: string | null
  tone: string | null
  platforms: string
  createdAt: Date
  updatedAt: Date
}): DraftContract {
  return {
    id: draft.id,
    title: draft.title,
    content: draft.content,
    mode: MODES.includes(draft.mode as DraftMode) ? (draft.mode as DraftMode) : 'post',
    html: draft.html,
    imageUrl: draft.imageUrl,
    tone: draft.tone,
    platforms: decodeStringArray(draft.platforms),
    createdAt: draft.createdAt.toISOString(),
    updatedAt: draft.updatedAt.toISOString(),
  }
}

export async function listDrafts(userId: string, limit = 50): Promise<DraftContract[]> {
  const drafts = await prisma.draft.findMany({
    where: { userId },
    orderBy: { updatedAt: 'desc' },
    take: limit,
  })
  return drafts.map(toDraftContract)
}

export interface DraftInput {
  title?: string | null
  content?: string
  mode?: string
  html?: string | null
  imageUrl?: string | null
  tone?: string | null
  platforms?: string[]
}

export async function saveDraft(userId: string, input: DraftInput, id?: string): Promise<DraftContract> {
  if (input.mode && !MODES.includes(input.mode as DraftMode)) {
    throw new ApiError('Unknown draft mode', 400)
  }

  const data = {
    title: input.title ?? null,
    content: input.content ?? '',
    mode: input.mode ?? 'post',
    html: input.html ?? null,
    imageUrl: input.imageUrl ?? null,
    tone: input.tone ?? null,
    platforms: encodeStringArray(input.platforms ?? []),
  }

  const draft = id
    ? await prisma.draft.update({ where: { id, userId }, data })
    : await prisma.draft.create({ data: { ...data, userId } })

  return toDraftContract(draft)
}

export async function deleteDraft(userId: string, id: string): Promise<void> {
  const result = await prisma.draft.deleteMany({ where: { id, userId } })
  if (result.count === 0) throw new ApiError('Draft not found', 404)
}
