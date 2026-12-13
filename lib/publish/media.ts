import path from 'node:path'
import { PublishError, type ResolvedMedia } from './types'

const MIME_BY_EXTENSION: Record<string, string> = {
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  m4v: 'video/x-m4v',
  webm: 'video/webm',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heic: 'image/heic',
}

const FILE_ROUTE_PATTERN = /^\/api\/files\/([A-Za-z0-9_-]+)\/content$/

export function isPublicUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

export function guessMimeType(reference: string): string {
  const extension = path.extname(new URL(reference, 'http://localhost').pathname).replace('.', '').toLowerCase()
  return MIME_BY_EXTENSION[extension] ?? 'application/octet-stream'
}

/** Media the provider fetches from a public URL. */
export function requirePublicMedia(media: ResolvedMedia[], platform: string): string {
  const url = media.find((item) => item.url)?.url
  if (!url) {
    throw new PublishError(
      `${platform} fetches media from a public URL. Attach a public image or video link to this post.`,
      'unsupported_media',
    )
  }
  return url
}

/** Media the provider accepts as bytes. */
export function requireBinaryMedia(media: ResolvedMedia[], platform: string): ResolvedMedia {
  const item = media.find((entry) => entry.buffer)
  if (!item) {
    throw new PublishError(`${platform} needs a media file for this post.`, 'unsupported_media')
  }
  return item
}

export function isVideo(media: ResolvedMedia): boolean {
  return media.mimeType.startsWith('video/')
}
