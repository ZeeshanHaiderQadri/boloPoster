import type { NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { apiErrorResponse, jsonResponse, readJsonBody, searchParamsToObject } from '@/lib/api'
import {
  createProjectSchema,
  projectInclude,
  projectsQuerySchema,
  toProjectContract,
} from '@/lib/projects'
import { prisma } from '@/lib/prisma'
import { encodeStringArray } from '@/lib/validation'
import { getWorkspaceUser } from '@/lib/workspace'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  try {
    const user = await getWorkspaceUser(request)
    const query = projectsQuerySchema.parse(searchParamsToObject(request.nextUrl))
    const where: Prisma.ProjectWhereInput = { userId: user.id }

    if (query.status) where.status = query.status.toUpperCase()
    if (query.q) {
      where.OR = [
        { name: { contains: query.q } },
        { description: { contains: query.q } },
      ]
    }

    const projects = await prisma.project.findMany({
      where,
      include: projectInclude,
      orderBy: { updatedAt: 'desc' },
    })

    return jsonResponse({ projects: projects.map(toProjectContract) })
  } catch (error) {
    return apiErrorResponse(error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getWorkspaceUser(request)
    const input = await readJsonBody(request, createProjectSchema)
    const project = await prisma.project.create({
      data: {
        userId: user.id,
        name: input.name,
        description: input.description,
        coverImage: input.coverImage ?? null,
        status: input.status.toUpperCase(),
        tags: encodeStringArray(input.tags),
      },
      include: projectInclude,
    })

    return jsonResponse({ project: toProjectContract(project) }, 201)
  } catch (error) {
    return apiErrorResponse(error)
  }
}
