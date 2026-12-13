import type { NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { ApiError, apiErrorResponse, jsonResponse, readJsonBody } from '@/lib/api'
import { patchProjectSchema, projectInclude, toProjectContract } from '@/lib/projects'
import { prisma } from '@/lib/prisma'
import { encodeStringArray, resourceIdSchema } from '@/lib/validation'
import { getWorkspaceUser } from '@/lib/workspace'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type RouteContext = { params: { id: string } }

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const user = await getWorkspaceUser(request)
    const id = resourceIdSchema.parse(context.params.id)
    const input = await readJsonBody(request, patchProjectSchema)
    const existing = await prisma.project.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    })
    if (!existing) throw new ApiError('Project not found', 404)

    const data: Prisma.ProjectUpdateInput = {}
    if (input.name !== undefined) data.name = input.name
    if (input.description !== undefined) data.description = input.description
    if (input.coverImage !== undefined) data.coverImage = input.coverImage
    if (input.status !== undefined) data.status = input.status.toUpperCase()
    if (input.tags !== undefined) data.tags = encodeStringArray(input.tags)

    const project = await prisma.project.update({
      where: { id },
      data,
      include: projectInclude,
    })
    return jsonResponse({ project: toProjectContract(project) })
  } catch (error) {
    return apiErrorResponse(error)
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const user = await getWorkspaceUser(request)
    const id = resourceIdSchema.parse(context.params.id)
    const existing = await prisma.project.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    })
    if (!existing) throw new ApiError('Project not found', 404)

    await prisma.$transaction([
      prisma.file.updateMany({
        where: { projectId: id, userId: user.id },
        data: { projectId: null },
      }),
      prisma.post.updateMany({
        where: { projectId: id, userId: user.id },
        data: { projectId: null },
      }),
      prisma.project.deleteMany({ where: { id, userId: user.id } }),
    ])

    return jsonResponse({ success: true })
  } catch (error) {
    return apiErrorResponse(error)
  }
}
