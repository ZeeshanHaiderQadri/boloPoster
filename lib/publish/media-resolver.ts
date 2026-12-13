import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { prisma } from '../prisma'
import { resolveStoredPath } from '../storage'
import { guessMimeType, isPublicUrl } from './media'
import { PublishError, type ResolvedMedia } from './types'

const FILE_ROUTE_PATTERN = /^\/api\/files\/([A-Za-z0-9_-]+)\/content$/

/**
 * Turns the media references of a post into something an adapter can send.
 *
 * A reference is either a public URL (the provider fetches it) or a file in
 * the local library (the provider receives the bytes). Local files are never
 * reachable by an external provider, because the file route is scoped to the
 * signed in workspace.
 */
export async function resolveMedia(references: string[], userId: string): Promise<ResolvedMedia[]> {
  const resolved: ResolvedMedia[] = []

  for (const reference of references) {
    const trimmed = reference.trim()
    if (!trimmed) continue

    if (isPublicUrl(trimmed)) {
      resolved.push({ url: trimmed, mimeType: guessMimeType(trimmed), filename: path.basename(new URL(trimmed).pathname) || 'media' })
      continue
    }

    const match = FILE_ROUTE_PATTERN.exec(trimmed)
    if (!match) {
      throw new PublishError(`"${trimmed}" is not a usable media reference`, 'unsupported_media')
    }

    const file = await prisma.file.findFirst({
      where: { id: match[1], userId },
      select: { name: true, path: true, mimeType: true },
    })
    if (!file) throw new PublishError(`Media file ${match[1]} was not found`, 'unsupported_media')

    const buffer = await readFile(resolveStoredPath(file.path))
    resolved.push({ buffer, mimeType: file.mimeType, filename: file.name })
  }

  return resolved
}
