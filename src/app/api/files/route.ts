import type { NextRequest } from 'next/server'
import { ApiError, apiErrorResponse, jsonResponse, searchParamsToObject } from '@/lib/api'
import {
  fileInclude,
  filesQuerySchema,
  parseUploadMetadata,
  toStoredFileContract,
  uploadMimeTypeSchema,
  validateUploadSize,
} from '@/lib/files'
import { prisma } from '@/lib/prisma'
import {
  assertSafeUpload,
  removeStoredFile,
  writeGeneratedFile,
} from '@/lib/storage'
import { encodeStringArray, sanitizeFileName } from '@/lib/validation'
import { getWorkspaceUser } from '@/lib/workspace'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  try {
    const user = await getWorkspaceUser(request)
    const query = filesQuerySchema.parse(searchParamsToObject(request.nextUrl))
    const files = await prisma.file.findMany({
      where: {
        userId: user.id,
        ...(query.projectId ? { projectId: query.projectId } : {}),
      },
      include: fileInclude,
      orderBy: { createdAt: 'desc' },
    })

    const contracts = files.map(toStoredFileContract).filter((file) => {
      if (query.type && file.type !== query.type) return false
      if (query.q) {
        const needle = query.q.toLocaleLowerCase()
        return file.name.toLocaleLowerCase().includes(needle) || file.tags.some((tag) => tag.toLocaleLowerCase().includes(needle))
      }
      return true
    })

    return jsonResponse({ files: contracts })
  } catch (error) {
    return apiErrorResponse(error)
  }
}

export async function POST(request: NextRequest) {
  let storedPath: string | null = null

  try {
    const user = await getWorkspaceUser(request)
    if (!request.headers.get('content-type')?.toLowerCase().startsWith('multipart/form-data')) {
      throw new ApiError('Multipart form data is required', 415)
    }
    validateUploadSize(0, request.headers.get('content-length'))

    const formData = await request.formData()
    const upload = formData.get('file')
    if (!(upload instanceof File)) throw new ApiError('A file is required')

    validateUploadSize(upload.size, request.headers.get('content-length'))
    const metadata = parseUploadMetadata(formData)
    const name = sanitizeFileName(metadata.name ?? upload.name)
    const mimeType = uploadMimeTypeSchema.parse(upload.type || 'application/octet-stream')

    if (metadata.projectId) {
      const project = await prisma.project.findFirst({
        where: { id: metadata.projectId, userId: user.id },
        select: { id: true },
      })
      if (!project) throw new ApiError('Project not found', 404)
    }

    const buffer = Buffer.from(await upload.arrayBuffer())
    validateUploadSize(buffer.byteLength, null)
    assertSafeUpload(name, mimeType, buffer)
    storedPath = await writeGeneratedFile(name, buffer)

    const file = await prisma.file.create({
      data: {
        userId: user.id,
        projectId: metadata.projectId ?? null,
        name,
        path: storedPath,
        size: buffer.byteLength,
        mimeType,
        tags: encodeStringArray(metadata.tags),
        public: metadata.public,
        width: metadata.width,
        height: metadata.height,
        duration: metadata.duration,
      },
      include: fileInclude,
    })

    storedPath = null
    return jsonResponse({ file: toStoredFileContract(file) }, 201)
  } catch (error) {
    if (storedPath) {
      await removeStoredFile(storedPath).catch((cleanupError) => {
        console.error('Failed to clean up local upload')
      })
    }
    return apiErrorResponse(error)
  }
}
