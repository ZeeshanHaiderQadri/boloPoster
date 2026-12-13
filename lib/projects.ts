import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import { coverImageSchema, tagsSchema } from './validation'

export interface ProjectContract {
  id: string
  name: string
  description: string
  coverImage: string | null
  status: 'active' | 'archived'
  tags: string[]
  fileCount: number
  postCount: number
  createdAt: string
  updatedAt: string
}

export const projectInclude = {
  _count: { select: { files: true, posts: true } },
} as const

export type ProjectWithCount = Prisma.ProjectGetPayload<{ include: typeof projectInclude }>

const descriptionSchema = z
  .string()
  .max(2000)
  .transform((value) => value.replace(/\r\n/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim())

export const projectsQuerySchema = z
  .object({
    status: z.enum(['active', 'archived']).optional(),
    q: z.string().trim().max(200).optional(),
  })
  .strict()

export const createProjectSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    description: descriptionSchema.optional().default(''),
    coverImage: coverImageSchema,
    status: z.enum(['active', 'archived']).optional().default('active'),
    tags: tagsSchema.optional().default([]),
  })
  .strict()
  .transform((value) => ({
    ...value,
    name: value.name.replace(/[\u0000-\u001f\u007f]/g, ''),
  }))
  .refine((value) => value.name.length > 0, 'Name is required')

export const patchProjectSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    description: descriptionSchema.optional(),
    coverImage: coverImageSchema,
    status: z.enum(['active', 'archived']).optional(),
    tags: tagsSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'No changes supplied')
  .transform((value) => ({
    ...value,
    name: value.name?.replace(/[\u0000-\u001f\u007f]/g, ''),
  }))
  .refine((value) => value.name === undefined || value.name.length > 0, 'Name is required')

export function toProjectContract(project: ProjectWithCount): ProjectContract {
  return {
    id: project.id,
    name: project.name,
    description: project.description ?? '',
    coverImage: project.coverImage,
    status: project.status === 'ARCHIVED' ? 'archived' : 'active',
    tags: JSON.parse(project.tags) as string[],
    fileCount: project._count.files,
    postCount: project._count.posts,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  }
}
