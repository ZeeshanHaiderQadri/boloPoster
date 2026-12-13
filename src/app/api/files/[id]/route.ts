import type { NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { ApiError, apiErrorResponse, jsonResponse, readJsonBody } from '@/lib/api'
import { fileInclude, patchFileSchema, toStoredFileContract } from '@/lib/files'
import { prisma } from '@/lib/prisma'
import { removeStoredFile } from '@/lib/storage'
import { encodeStringArray, resourceIdSchema } from '@/lib/validation'
import { getWorkspaceUser } from '@/lib/workspace'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type RouteContext = { params: { id: string } }

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const user = await getWorkspaceUser(request)
    const id = resourceIdSchema.parse(context.params.id)
    const input = await readJsonBody(request, patchFileSchema)
    const existing = await prisma.file.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    })
    if (!existing) throw new ApiError('File not found', 404)

    if (input.projectId) {
      const project = await prisma.project.findFirst({
        where: { id: input.projectId, userId: user.id },
        select: { id: true },
      })
      if (!project) throw new ApiError('Project not found', 404)
    }

    const data: Prisma.FileUpdateInput = {}
    if (input.name !== undefined) data.name = input.name
    if (input.tags !== undefined) data.tags = encodeStringArray(input.tags)
    if (input.projectId !== undefined) data.project = input.projectId ? { connect: { id: input.projectId } } : { disconnect: true }
    if (input.public !== undefined) data.public = input.public
    if (input.width !== undefined) data.width = input.width
    if (input.height !== undefined) data.height = input.height
    if (input.duration !== undefined) data.duration = input.duration

    const file = await prisma.file.update({ where: { id }, data, include: fileInclude })
    return jsonResponse({ file: toStoredFileContract(file) })
  } catch (error) {
    return apiErrorResponse(error)
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const user = await getWorkspaceUser(request)
    const id = resourceIdSchema.parse(context.params.id)
    const existing = await prisma.file.findFirst({
      where: { id, userId: user.id },
      select: { id: true, path: true },
    })
    if (!existing) throw new ApiError('File not found', 404)

    await prisma.file.deleteMany({ where: { id, userId: user.id } })
    await removeStoredFile(existing.path)
    return jsonResponse({ success: true })
  } catch (error) {
    return apiErrorResponse(error)
  }
}
