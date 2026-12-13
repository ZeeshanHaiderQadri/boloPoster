import { ApiError } from './api'
import { publishToAccount, PublishError } from './publish'
import { prisma } from './prisma'
import { dispatchWebhook } from './webhooks'
import { decodeStringArray, encodeStringArray, resourceIdSchema } from './validation'
import type { Prisma } from '@prisma/client'
import { z } from 'zod'

export const createPostSchema = z
  .object({
    content: z.string().max(20_000),
    mediaUrls: z.array(z.string().trim().max(2048)).max(10).default([]),
    accountIds: z.array(resourceIdSchema).min(1).max(20),
    scheduledAt: z.string().datetime().nullable().optional(),
    projectId: resourceIdSchema.nullable().optional(),
  })
  .strict()

export const schedulePostSchema = z
  .object({
    scheduledAt: z.string().datetime(),
  })
  .strict()

/** Reads the settings of a connection, ignoring a broken value. */
function decodeStringMap(value: string | null | undefined): Record<string, string> {
  if (!value) return {}
  try {
    const parsed: unknown = JSON.parse(value)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const result: Record<string, string> = {}
    for (const [key, entry] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof entry === 'string') result[key] = entry
    }
    return result
  } catch {
    return {}
  }
}

export const POST_STATUS = {
  DRAFT: 'DRAFT',
  SCHEDULED: 'SCHEDULED',
  PUBLISHING: 'PUBLISHING',
  PUBLISHED: 'PUBLISHED',
  PARTIAL: 'PARTIAL',
  FAILED: 'FAILED',
} as const

export const DELIVERY_STATUS = {
  PENDING: 'PENDING',
  PUBLISHING: 'PUBLISHING',
  PUBLISHED: 'PUBLISHED',
  FAILED: 'FAILED',
} as const

export interface CreatePostInput {
  userId: string
  content: string
  mediaUrls: string[]
  accountIds: string[]
  scheduledAt?: Date | null
  projectId?: string | null
}

export const postInclude = {
  deliveries: {
    include: {
      socialAccount: {
        select: {
          id: true,
          provider: true,
          providerAccountId: true,
          accountName: true,
          accountHandle: true,
          tokenContext: true,
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  },
  schedule: true,
} as const

export type PostWithDeliveries = Prisma.PostGetPayload<{ include: typeof postInclude }>

export interface PostDeliveryContract {
  id: string
  platform: string
  status: string
  externalId: string | null
  externalUrl: string | null
  error: string | null
  accountId: string
  accountName: string | null
  accountHandle: string | null
}

export interface PostContract {
  id: string
  content: string
  mediaUrls: string[]
  status: string
  publishedAt: string | null
  error: string | null
  createdAt: string
  updatedAt: string
  scheduledAt: string | null
  deliveries: PostDeliveryContract[]
}

export function toPostContract(post: PostWithDeliveries): PostContract {
  return {
    id: post.id,
    content: post.content,
    mediaUrls: decodeStringArray(post.mediaUrls),
    status: post.status,
    publishedAt: post.publishedAt ? post.publishedAt.toISOString() : null,
    error: post.error,
    createdAt: post.createdAt.toISOString(),
    updatedAt: post.updatedAt.toISOString(),
    scheduledAt: post.schedule ? post.schedule.scheduledAt.toISOString() : null,
    deliveries: post.deliveries.map((delivery) => ({
      id: delivery.id,
      platform: delivery.platform,
      status: delivery.status,
      externalId: delivery.externalId,
      externalUrl: delivery.externalUrl,
      error: delivery.error,
      accountId: delivery.socialAccount.id,
      accountName: delivery.socialAccount.accountName,
      accountHandle: delivery.socialAccount.accountHandle,
    })),
  }
}

/**
 * Creates a master post and one delivery per connected account. The post
 * fans out to every target, and each delivery keeps its own result.
 */
export async function createPost(input: CreatePostInput) {
  const content = input.content.trim()
  if (!content && input.mediaUrls.length === 0) {
    throw new ApiError('A post needs text or media', 400)
  }
  if (input.accountIds.length === 0) {
    throw new ApiError('Choose at least one connected account', 400)
  }

  const accounts = await prisma.socialAccount.findMany({
    where: { id: { in: input.accountIds }, userId: input.userId },
    select: { id: true, provider: true },
  })
  if (accounts.length !== new Set(input.accountIds).size) {
    throw new ApiError('One or more accounts are not connected', 400)
  }

  const scheduled = input.scheduledAt ? new Date(input.scheduledAt) : null
  if (scheduled && Number.isNaN(scheduled.getTime())) {
    throw new ApiError('Invalid schedule time', 400)
  }

  return prisma.post.create({
    data: {
      userId: input.userId,
      projectId: input.projectId ?? null,
      content,
      mediaUrls: encodeStringArray(input.mediaUrls),
      status: scheduled ? POST_STATUS.SCHEDULED : POST_STATUS.DRAFT,
      deliveries: {
        create: accounts.map((account) => ({
          socialAccountId: account.id,
          platform: account.provider,
          status: DELIVERY_STATUS.PENDING,
        })),
      },
      ...(scheduled
        ? { schedule: { create: { userId: input.userId, scheduledAt: scheduled, status: 'SCHEDULED' } } }
        : {}),
    },
    include: postInclude,
  })
}

export async function listPosts(userId: string, limit = 50) {
  return prisma.post.findMany({
    where: { userId },
    include: postInclude,
    orderBy: { createdAt: 'desc' },
    take: limit,
  })
}

export async function getPost(postId: string, userId: string) {
  const post = await prisma.post.findFirst({
    where: { id: postId, userId },
    include: postInclude,
  })
  if (!post) throw new ApiError('Post not found', 404)
  return post
}

export async function schedulePost(postId: string, userId: string, scheduledAt: Date) {
  const post = await getPost(postId, userId)
  if (Number.isNaN(scheduledAt.getTime())) {
    throw new ApiError('Invalid schedule time', 400)
  }

  await prisma.schedule.upsert({
    where: { postId: post.id },
    update: { scheduledAt, status: 'SCHEDULED' },
    create: { postId: post.id, userId, scheduledAt, status: 'SCHEDULED' },
  })

  return prisma.post.update({
    where: { id: post.id },
    data: { status: POST_STATUS.SCHEDULED },
    include: postInclude,
  })
}

export interface PublishOutcome {
  postId: string
  published: number
  failed: number
  deliveries: {
    id: string
    platform: string
    status: string
    externalId: string | null
    externalUrl: string | null
    error: string | null
  }[]
}

/**
 * Publishes every delivery of a post. A failure on one account never stops
 * the others, so a post can land on some platforms and fail on others.
 */
export async function publishPost(postId: string, userId: string): Promise<PublishOutcome> {
  const post = await prisma.post.findFirst({
    where: { id: postId, userId },
    include: { deliveries: { include: { socialAccount: true } }, schedule: true },
  })
  if (!post) throw new ApiError('Post not found', 404)

  const mediaUrls = decodeStringArray(post.mediaUrls)
  await prisma.post.update({
    where: { id: post.id },
    data: { status: POST_STATUS.PUBLISHING, error: null },
  })

  let published = 0
  let failed = 0

  for (const delivery of post.deliveries) {
    if (delivery.status === DELIVERY_STATUS.PUBLISHED) {
      published += 1
      continue
    }

    await prisma.postDelivery.update({
      where: { id: delivery.id },
      data: { status: DELIVERY_STATUS.PUBLISHING, error: null },
    })

    try {
      const result = await publishToAccount(
        {
          id: delivery.socialAccount.id,
          provider: delivery.socialAccount.provider,
          providerAccountId: delivery.socialAccount.providerAccountId,
          accountName: delivery.socialAccount.accountName,
          accountHandle: delivery.socialAccount.accountHandle,
          accessToken: delivery.socialAccount.accessToken,
          refreshToken: delivery.socialAccount.refreshToken,
          expiresAt: delivery.socialAccount.expiresAt,
          tokenContext: delivery.socialAccount.tokenContext,
          pageId: delivery.socialAccount.pageId,
          config: decodeStringMap(delivery.socialAccount.config),
        },
        post.content,
        mediaUrls,
        post.userId,
      )

      await prisma.postDelivery.update({
        where: { id: delivery.id },
        data: {
          status: DELIVERY_STATUS.PUBLISHED,
          externalId: result.externalId ?? null,
          externalUrl: result.externalUrl ?? null,
          publishedAt: new Date(),
          error: null,
        },
      })
      published += 1

      await dispatchWebhook(post.userId, {
        event: 'post.published',
        postId: post.id,
        platform: delivery.platform,
        accountId: delivery.socialAccountId,
        externalId: result.externalId,
        externalUrl: result.externalUrl,
        content: post.content,
      })
    } catch (error) {
      const message =
        error instanceof PublishError ? error.message : 'The post could not be published'
      await prisma.postDelivery.update({
        where: { id: delivery.id },
        data: { status: DELIVERY_STATUS.FAILED, error: message },
      })
      failed += 1

      await dispatchWebhook(post.userId, {
        event: 'post.failed',
        postId: post.id,
        platform: delivery.platform,
        accountId: delivery.socialAccountId,
        content: post.content,
      })
    }
  }

  const status =
    failed === 0
      ? POST_STATUS.PUBLISHED
      : published === 0
        ? POST_STATUS.FAILED
        : POST_STATUS.PARTIAL

  await prisma.post.update({
    where: { id: post.id },
    data: {
      status,
      publishedAt: status === POST_STATUS.PUBLISHED ? new Date() : null,
      error: failed > 0 ? `${failed} of ${post.deliveries.length} deliveries failed` : null,
    },
  })

  if (post.schedule) {
    await prisma.schedule.update({
      where: { id: post.schedule.id },
      data: { status: 'DONE' },
    })
  }

  const deliveries = await prisma.postDelivery.findMany({
    where: { postId: post.id },
    select: {
      id: true,
      platform: true,
      status: true,
      externalId: true,
      externalUrl: true,
      error: true,
    },
    orderBy: { createdAt: 'asc' },
  })

  return { postId: post.id, published, failed, deliveries }
}

/**
 * Publishes the posts whose schedule is due. The schedule is claimed
 * atomically so two workers never publish the same post twice.
 */
export async function processDueSchedules(now = new Date()): Promise<number> {
  const due = await prisma.schedule.findMany({
    where: { scheduledAt: { lte: now }, status: 'SCHEDULED', postId: { not: null } },
    select: { id: true, postId: true, userId: true },
    take: 25,
  })

  let processed = 0
  for (const schedule of due) {
    if (!schedule.postId) continue

    const claimed = await prisma.schedule.updateMany({
      where: { id: schedule.id, status: 'SCHEDULED' },
      data: { status: 'PROCESSING' },
    })
    if (claimed.count !== 1) continue

    try {
      await publishPost(schedule.postId, schedule.userId)
      processed += 1
    } catch (error) {
      console.error('Scheduled post failed', schedule.postId)
      await prisma.schedule.update({
        where: { id: schedule.id },
        data: { status: 'FAILED' },
      })
    }
  }

  return processed
}
