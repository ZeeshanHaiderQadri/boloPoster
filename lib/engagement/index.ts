import { prisma } from '../prisma'
import { ensureFreshToken } from '../publish/token'
import type { PublishAccount } from '../publish/types'
import { decodeStringMap } from '../validation'
import { readEngagement } from './fetchers'
import type { EngagementMetrics, EngagementOutcome } from './types'

export { readEngagement }
export type { EngagementMetrics, EngagementOutcome }

/** The counters of one delivery, as they are stored. */
export interface EngagementSnapshot {
  likes: number | null
  comments: number | null
  shares: number | null
  views: number | null
  /** When the numbers were read from the platform. */
  engagementAt: string | null
}

/** The totals of the workspace, and the split by platform. */
export interface EngagementSummary {
  likes: number
  comments: number
  shares: number
  views: number
  /** The deliveries that were read at least once. */
  tracked: number
  /** The deliveries that were published but cannot report anything. */
  untracked: number
  /** When the numbers were read the last time. */
  refreshedAt: string | null
  byPlatform: {
    platform: string
    likes: number
    comments: number
    shares: number
    views: number
    tracked: number
  }[]
}

function toAccount(record: {
  id: string
  provider: string
  providerAccountId: string
  accountName: string | null
  accountHandle: string | null
  accessToken: string
  refreshToken: string | null
  expiresAt: Date | null
  tokenContext: string
  pageId: string | null
  config: string
}): PublishAccount {
  return {
    id: record.id,
    provider: record.provider,
    providerAccountId: record.providerAccountId,
    accountName: record.accountName,
    accountHandle: record.accountHandle,
    accessToken: record.accessToken,
    refreshToken: record.refreshToken,
    expiresAt: record.expiresAt,
    tokenContext: record.tokenContext,
    pageId: record.pageId,
    config: decodeStringMap(record.config),
  }
}

/**
 * Reads the numbers of one delivery and writes them down.
 *
 * A platform that refuses the request does not throw the whole refresh away:
 * the delivery keeps the numbers it had, and the reason is recorded on the
 * delivery so the dashboard can say what is wrong.
 */
export async function refreshDelivery(deliveryId: string): Promise<EngagementOutcome> {
  const delivery = await prisma.postDelivery.findUnique({
    where: { id: deliveryId },
    include: { socialAccount: true },
  })
  if (!delivery) {
    return { supported: false, metrics: {}, reason: 'The delivery is not here.' }
  }

  let accessToken = delivery.socialAccount.accessToken
  try {
    accessToken = await ensureFreshToken(toAccount(delivery.socialAccount))
  } catch {
    // The token is not fresh. The read below fails on its own with a
    // message that says the connection has to be renewed.
  }

  const outcome = await readEngagement(
    {
      provider: delivery.socialAccount.provider,
      providerAccountId: delivery.socialAccount.providerAccountId,
      accountHandle: delivery.socialAccount.accountHandle,
      accessToken,
      pageId: delivery.socialAccount.pageId,
      config: decodeStringMap(delivery.socialAccount.config),
    },
    { externalId: delivery.externalId, externalUrl: delivery.externalUrl },
  )

  const metrics = outcome.metrics
  const hasNumbers = metrics.likes !== undefined || metrics.comments !== undefined ||
    metrics.shares !== undefined || metrics.views !== undefined

  await prisma.postDelivery.update({
    where: { id: delivery.id },
    data: {
      likes: metrics.likes ?? delivery.likes,
      comments: metrics.comments ?? delivery.comments,
      shares: metrics.shares ?? delivery.shares,
      views: metrics.views ?? delivery.views,
      engagementAt: hasNumbers ? new Date() : delivery.engagementAt,
    },
  })

  return outcome
}

/**
 * Reads the numbers of every published delivery of a post. One platform that
 * refuses does not stop the others.
 */
export async function refreshPost(postId: string, userId: string): Promise<{
  refreshed: number
  failed: number
  deliveries: { id: string; platform: string; supported: boolean; reason?: string }[]
}> {
  const post = await prisma.post.findFirst({
    where: { id: postId, userId },
    include: { deliveries: { select: { id: true, platform: true } } },
  })
  if (!post) throw new Error('Post not found')

  const deliveries: { id: string; platform: string; supported: boolean; reason?: string }[] = []
  let refreshed = 0
  let failed = 0

  for (const delivery of post.deliveries) {
    const outcome = await refreshDelivery(delivery.id)
    const supported = outcome.supported
    if (supported) refreshed += 1
    else failed += 1
    deliveries.push({ id: delivery.id, platform: delivery.platform, supported, reason: outcome.reason })
  }

  return { refreshed, failed, deliveries }
}

/**
 * Reads the numbers of every published delivery of the workspace.
 *
 * The deliveries are read in small batches, so a workspace with a lot of
 * history does not turn into one very long request.
 */
export async function refreshWorkspace(userId: string, limit = 100): Promise<{
  refreshed: number
  failed: number
}> {
  const deliveries = await prisma.postDelivery.findMany({
    where: {
      status: 'PUBLISHED',
      externalId: { not: null },
      post: { userId },
    },
    select: { id: true },
    orderBy: { publishedAt: 'desc' },
    take: limit,
  })

  let refreshed = 0
  let failed = 0
  for (const delivery of deliveries) {
    const outcome = await refreshDelivery(delivery.id)
    if (outcome.supported) refreshed += 1
    else failed += 1
  }

  return { refreshed, failed }
}

/** The counters of the workspace, as they were stored. */
export async function summary(userId: string): Promise<EngagementSummary> {
  const deliveries = await prisma.postDelivery.findMany({
    where: { post: { userId } },
    select: {
      platform: true,
      status: true,
      likes: true,
      comments: true,
      shares: true,
      views: true,
      engagementAt: true,
    },
  })

  const totals = { likes: 0, comments: 0, shares: 0, views: 0 }
  const platforms = new Map<string, { likes: number; comments: number; shares: number; views: number; tracked: number }>()
  let tracked = 0
  let untracked = 0
  let refreshedAt: Date | null = null

  for (const delivery of deliveries) {
    const platform = platforms.get(delivery.platform) ?? { likes: 0, comments: 0, shares: 0, views: 0, tracked: 0 }
    const hasAny = delivery.likes !== null || delivery.comments !== null ||
      delivery.shares !== null || delivery.views !== null

    if (delivery.status === 'PUBLISHED' && !hasAny) untracked += 1
    if (hasAny) {
      tracked += 1
      platform.tracked += 1
      if (delivery.likes) totals.likes += delivery.likes
      if (delivery.comments) totals.comments += delivery.comments
      if (delivery.shares) totals.shares += delivery.shares
      if (delivery.views) totals.views += delivery.views
      platform.likes += delivery.likes ?? 0
      platform.comments += delivery.comments ?? 0
      platform.shares += delivery.shares ?? 0
      platform.views += delivery.views ?? 0
    }

    if (delivery.engagementAt && (!refreshedAt || delivery.engagementAt > refreshedAt)) {
      refreshedAt = delivery.engagementAt
    }

    platforms.set(delivery.platform, platform)
  }

  return {
    ...totals,
    tracked,
    untracked,
    refreshedAt: refreshedAt ? refreshedAt.toISOString() : null,
    byPlatform: Array.from(platforms.entries())
      .map(([platform, values]) => ({ platform, ...values }))
      .sort((a, b) => b.tracked - a.tracked),
  }
}

/** The numbers of a single delivery, as they were stored. */
export function snapshot(delivery: {
  likes: number | null
  comments: number | null
  shares: number | null
  views: number | null
  engagementAt: Date | null
}): EngagementSnapshot {
  return {
    likes: delivery.likes,
    comments: delivery.comments,
    shares: delivery.shares,
    views: delivery.views,
    engagementAt: delivery.engagementAt ? delivery.engagementAt.toISOString() : null,
  }
}
