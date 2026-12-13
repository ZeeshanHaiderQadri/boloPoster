import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { Readable } from 'node:stream'
import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { ApiError, apiErrorResponse, jsonResponse, searchParamsToObject } from '@/lib/api'
import { prisma } from '@/lib/prisma'
import { getFileType, resolveStoredPath, safeContentType } from '@/lib/storage'
import { resourceIdSchema } from '@/lib/validation'
import { getWorkspaceUser } from '@/lib/workspace'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type RouteContext = { params: { id: string } }
type ByteRange = { start: number; end: number }

const contentQuerySchema = z.object({ download: z.enum(['1', 'true']).optional() }).strict()

function parseRange(value: string, size: number): ByteRange | null | 'unsatisfiable' {
  const match = /^bytes=(\d*)-(\d*)$/.exec(value.trim())
  if (!match || (!match[1] && !match[2])) return null
  if (!match[1]) {
    const suffix = Number(match[2])
    if (!Number.isSafeInteger(suffix) || suffix <= 0 || size === 0) return 'unsatisfiable'
    return { start: Math.max(0, size - suffix), end: size - 1 }
  }

  const start = Number(match[1])
  const end = match[2] ? Number(match[2]) : size - 1
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= size || start > end) {
    return 'unsatisfiable'
  }
  return { start, end: Math.min(end, size - 1) }
}

function contentDisposition(name: string, download: boolean): string {
  const fallback = name
    .normalize('NFKD')
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/[\\"]/g, '_')
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)
  return `${download ? 'attachment' : 'inline'}; filename="${fallback}"; filename*=UTF-8''${encoded}`
}

function isInlinePreview(name: string, mimeType: string): boolean {
  const type = getFileType(name, mimeType)
  const mime = mimeType.toLowerCase()
  return type === 'image' || type === 'video' || mime.startsWith('audio/') || mime === 'application/pdf'
}

async function getOwnedFile(request: NextRequest, context: RouteContext) {
  const user = await getWorkspaceUser(request)
  const id = resourceIdSchema.parse(context.params.id)
  const query = contentQuerySchema.parse(searchParamsToObject(request.nextUrl))
  const file = await prisma.file.findFirst({
    where: { id, userId: user.id },
    select: { name: true, path: true, mimeType: true },
  })
  if (!file) throw new ApiError('File not found', 404)
  return { file, download: query.download === '1' || query.download === 'true' }
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { file, download } = await getOwnedFile(request, context)
    const filePath = resolveStoredPath(file.path)
    const info = await stat(filePath)
    if (!info.isFile()) throw new ApiError('Stored file is unavailable', 404)

    const mimeType = safeContentType(file.mimeType)
    const headers = new Headers({
      'Content-Type': mimeType,
      'Content-Length': String(info.size),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, no-store',
      'Content-Disposition': contentDisposition(file.name, download || !isInlinePreview(file.name, mimeType)),
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "sandbox; default-src 'none'",
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Referrer-Policy': 'no-referrer',
    })

    const rangeHeader = request.headers.get('range')
    let range: ByteRange | null = null
    if (rangeHeader) {
      const parsedRange = parseRange(rangeHeader, info.size)
      if (parsedRange === 'unsatisfiable') {
        headers.set('Content-Range', `bytes */${info.size}`)
        headers.set('Content-Length', '0')
        return new Response(null, { status: 416, headers })
      }
      range = parsedRange
    }

    if (range) {
      headers.set('Content-Range', `bytes ${range.start}-${range.end}/${info.size}`)
      headers.set('Content-Length', String(range.end - range.start + 1))
    }

    if (request.method === 'HEAD') return new Response(null, { headers })
    const stream = createReadStream(filePath, range ? { start: range.start, end: range.end } : undefined)
    return new Response(Readable.toWeb(stream as unknown as NodeJS.ReadableStream) as unknown as ReadableStream, {
      status: range ? 206 : 200,
      headers,
    })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return jsonResponse({ error: 'Stored file is unavailable' }, 404)
    }
    return apiErrorResponse(error)
  }
}

export async function HEAD(request: NextRequest, context: RouteContext) {
  return GET(request, context)
}
