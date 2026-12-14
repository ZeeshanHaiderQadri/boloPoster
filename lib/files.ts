import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import { ApiError } from './api'
import { prisma } from './prisma'
import { getFileType, MAX_UPLOAD_BYTES, removeStoredFile, writeGeneratedFile } from './storage'
import { decodeStringArray, encodeStringArray, resourceIdSchema, shortNameSchema, tagsSchema } from './validation'

export interface StoredFileContract {
  id: string
  name: string
  type: 'image' | 'video' | 'document' | 'archive' | 'code' | 'presentation' | 'spreadsheet'
  size: number
  mimeType: string
  createdAt: string
  updatedAt: string
  url: string
  tags: string[]
  projectId: string | null
  projectName: string | null
  public: boolean
  width: number | null
  height: number | null
  duration: number | null
}

export const fileInclude = {
  project: { select: { name: true } },
} as const

export type FileWithProject = Prisma.FileGetPayload<{ include: typeof fileInclude }>

const dimensionSchema = z.number().int().positive().max(100_000).nullable()
const durationSchema = z.number().finite().positive().max(604_800).nullable()

export const fileMetadataSchema = z
  .object({
    name: shortNameSchema.optional(),
    tags: tagsSchema.optional().default([]),
    projectId: resourceIdSchema.nullable().optional(),
    public: z.boolean().optional().default(false),
    width: dimensionSchema.optional(),
    height: dimensionSchema.optional(),
    duration: durationSchema.optional(),
  })
  .strict()

export const patchFileSchema = z
  .object({
    name: shortNameSchema.optional(),
    tags: tagsSchema.optional(),
    projectId: resourceIdSchema.nullable().optional(),
    public: z.boolean().optional(),
    width: dimensionSchema.optional(),
    height: dimensionSchema.optional(),
    duration: durationSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'No changes supplied')

export const filesQuerySchema = z
  .object({
    type: z.enum(['image', 'video', 'document', 'archive', 'code', 'presentation', 'spreadsheet']).optional(),
    projectId: resourceIdSchema.optional(),
    q: z.string().trim().max(200).optional(),
  })
  .strict()

export const uploadMimeTypeSchema = z
  .string()
  .trim()
  .max(255)
  .regex(/^[a-zA-Z0-9!#$&^_.+-]+\/[a-zA-Z0-9!#$&^_.+-]+$/, 'Invalid MIME type')
  .transform((value) => value.toLowerCase())

export function parseUploadMetadata(formData: FormData): z.infer<typeof fileMetadataSchema> {
  const direct: Record<string, unknown> = {}
  const rawMetadata = formData.get('metadata')

  let metadata: Record<string, unknown> = {}
  if (rawMetadata !== null) {
    if (typeof rawMetadata !== 'string') throw new ApiError('Invalid file metadata')
    try {
      const parsed: unknown = JSON.parse(rawMetadata)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid object')
      metadata = parsed as Record<string, unknown>
    } catch {
      throw new ApiError('Invalid file metadata')
    }
  }

  for (const key of ['name', 'projectId'] as const) {
    const value = formData.get(key)
    if (typeof value === 'string') direct[key] = value === '' && key === 'projectId' ? null : value
  }

  const rawTags = formData.get('tags')
  if (typeof rawTags === 'string') {
    try {
      const parsed: unknown = JSON.parse(rawTags)
      direct.tags = Array.isArray(parsed) ? parsed : rawTags.split(',')
    } catch {
      direct.tags = rawTags.split(',')
    }
  }

  const rawPublic = formData.get('public')
  if (rawPublic !== null) {
    if (rawPublic !== 'true' && rawPublic !== 'false') throw new ApiError('public must be true or false')
    direct.public = rawPublic === 'true'
  }

  for (const key of ['width', 'height', 'duration'] as const) {
    const value = formData.get(key)
    if (typeof value === 'string') {
      if (value === '') direct[key] = null
      else {
        const number = Number(value)
        if (!Number.isFinite(number)) throw new ApiError(`${key} must be a number`)
        direct[key] = number
      }
    }
  }

  return fileMetadataSchema.parse({ ...metadata, ...direct })
}

export function validateUploadSize(size: number, contentLength: string | null): void {
  if (contentLength) {
    const length = Number(contentLength)
    if (Number.isFinite(length) && length > MAX_UPLOAD_BYTES + 1024 * 1024) {
      throw new ApiError('File exceeds the 25MB upload limit', 413)
    }
  }
  if (size > MAX_UPLOAD_BYTES) throw new ApiError('File exceeds the 25MB upload limit', 413)
}

export function toStoredFileContract(file: FileWithProject): StoredFileContract {
  return {
    id: file.id,
    name: file.name,
    type: getFileType(file.name, file.mimeType),
    size: file.size,
    mimeType: file.mimeType,
    createdAt: file.createdAt.toISOString(),
    updatedAt: file.updatedAt.toISOString(),
    url: `/api/files/${file.id}/content`,
    tags: decodeStringArray(file.tags),
    projectId: file.projectId,
    projectName: file.project?.name ?? null,
    public: file.public,
    width: file.width,
    height: file.height,
    duration: file.duration,
  }
}

/**
 * What kind of picture the bytes really are.
 *
 * A provider may say a picture is a PNG and send a JPEG. The bytes are what
 * the platform will look at, so they are what decides.
 */
export function sniffImageType(buffer: Buffer): string {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg'
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'image/png'
  }
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'image/webp'
  }
  if (buffer.length >= 6 && buffer.subarray(0, 6).toString('ascii').startsWith('GIF8')) {
    return 'image/gif'
  }
  return 'image/png'
}

/**
 * Puts a picture that a model drew into the library.
 *
 * A picture that only lives at the address of the provider cannot be
 * published: most platforms fetch the file themselves, and the address of a
 * provider is often gone within the hour. The picture is therefore kept here,
 * where the publisher can pick it up.
 */
export async function storeDrawnPicture(
  userId: string,
  image: { url?: string; data?: string; mimeType: string },
  name = 'drawn picture',
): Promise<StoredFileContract> {
  let buffer: Buffer

  if (image.data) {
    buffer = Buffer.from(image.data, 'base64')
  } else if (image.url) {
    const response = await fetch(image.url, { signal: AbortSignal.timeout(60_000) }).catch(() => null)
    if (!response || !response.ok) {
      throw new ApiError('The picture could not be fetched from the provider', 502)
    }
    buffer = Buffer.from(await response.arrayBuffer())
  } else {
    throw new ApiError('The model returned no picture', 502)
  }

  validateUploadSize(buffer.byteLength, null)

  // The bytes decide what the picture is, not what the provider said.
  const mimeType = sniffImageType(buffer)
  const extension = mimeType === 'image/jpeg' ? 'jpg' : mimeType.split('/')[1] ?? 'png'
  const fileName = `${name.replace(/\.[a-z0-9]+$/i, '')}.${extension.replace(/[^a-z0-9]/gi, '')}`
  const storedPath = await writeGeneratedFile(fileName, buffer)

  try {
    const file = await prisma.file.create({
      data: {
        userId,
        name: fileName,
        path: storedPath,
        size: buffer.byteLength,
        mimeType,
        tags: encodeStringArray(['drawn']),
      },
      include: fileInclude,
    })
    return toStoredFileContract(file)
  } catch (error) {
    await removeStoredFile(storedPath).catch(() => undefined)
    throw error
  }
}
