import { prisma } from './prisma'

/** One day of the chart. */
export interface AnalyticsDay {
  date: string
  /** The posts that went out that day. */
  posts: number
  likes: number
  comments: number
  shares: number
  views: number
}

export interface AnalyticsPlatform {
  platform: string
  posts: number
  likes: number
  comments: number
  shares: number
  views: number
}

export interface AnalyticsPost {
  id: string
  content: string
  platform: string
  accountName: string | null
  externalUrl: string | null
  publishedAt: string | null
  likes: number
  comments: number
  shares: number
  views: number
  /** Everything that was counted together. */
  total: number
}

export interface WorkspaceAnalytics {
  range: string
  totals: {
    published: number
    scheduled: number
    failed: number
    drafts: number
    deliveries: number
    likes: number
    comments: number
    shares: number
    views: number
    /** The share of the deliveries that reported anything at all. */
    trackedShare: number
  }
  days: AnalyticsDay[]
  platforms: AnalyticsPlatform[]
  topPosts: AnalyticsPost[]
}

const RANGE_DAYS: Record<string, number> = { '7d': 7, '30d': 30, '90d': 90, '1y': 365 }

function dayKey(value: Date): string {
  return value.toISOString().slice(0, 10)
}

function emptyDay(date: string): AnalyticsDay {
  return { date, posts: 0, likes: 0, comments: 0, shares: 0, views: 0 }
}

/**
 * The numbers of the workspace, read from the database.
 *
 * The engagement of a post is counted on the day the post went out, so the
 * chart shows how much attention the posts of that day have collected so far.
 */
export async function workspaceAnalytics(userId: string, range = '30d'): Promise<WorkspaceAnalytics> {
  const days = RANGE_DAYS[range] ?? 30
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000)
  since.setHours(0, 0, 0, 0)

  const [posts, deliveries] = await Promise.all([
    prisma.post.findMany({
      where: { userId },
      select: { id: true, content: true, status: true, publishedAt: true },
    }),
    prisma.postDelivery.findMany({
      where: { post: { userId } },
      select: {
        id: true,
        postId: true,
        platform: true,
        status: true,
        externalUrl: true,
        publishedAt: true,
        likes: true,
        comments: true,
        shares: true,
        views: true,
        engagementAt: true,
        socialAccount: { select: { accountName: true } },
        post: { select: { content: true } },
      },
    }),
  ])

  const totals = {
    published: posts.filter((post) => post.status === 'PUBLISHED').length,
    scheduled: posts.filter((post) => post.status === 'SCHEDULED').length,
    failed: posts.filter((post) => post.status === 'FAILED' || post.status === 'PARTIAL').length,
    drafts: posts.filter((post) => post.status === 'DRAFT').length,
    deliveries: deliveries.length,
    likes: 0,
    comments: 0,
    shares: 0,
    views: 0,
    trackedShare: 0,
  }

  let tracked = 0
  const published = deliveries.filter((delivery) => delivery.status === 'PUBLISHED')
  for (const delivery of published) {
    const hasAny =
      delivery.likes !== null ||
      delivery.comments !== null ||
      delivery.shares !== null ||
      delivery.views !== null
    if (hasAny) tracked += 1
    totals.likes += delivery.likes ?? 0
    totals.comments += delivery.comments ?? 0
    totals.shares += delivery.shares ?? 0
    totals.views += delivery.views ?? 0
  }
  totals.trackedShare = published.length ? Math.round((tracked / published.length) * 100) : 0

  // The chart gets one point per day, including the days without a post.
  const byDay = new Map<string, AnalyticsDay>()
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const day = new Date(since.getTime() + offset * 24 * 60 * 60 * 1000)
    byDay.set(dayKey(day), emptyDay(dayKey(day)))
  }

  const platformMap = new Map<string, AnalyticsPlatform>()
  const topPosts: AnalyticsPost[] = []

  for (const delivery of deliveries) {
    const likes = delivery.likes ?? 0
    const comments = delivery.comments ?? 0
    const shares = delivery.shares ?? 0
    const views = delivery.views ?? 0

    const platform = platformMap.get(delivery.platform) ?? {
      platform: delivery.platform,
      posts: 0,
      likes: 0,
      comments: 0,
      shares: 0,
      views: 0,
    }
    platform.posts += 1
    platform.likes += likes
    platform.comments += comments
    platform.shares += shares
    platform.views += views
    platformMap.set(delivery.platform, platform)

    const when = delivery.publishedAt ?? delivery.engagementAt
    if (when && when >= since) {
      const key = dayKey(when)
      const entry = byDay.get(key)
      if (entry) {
        entry.posts += 1
        entry.likes += likes
        entry.comments += comments
        entry.shares += shares
        entry.views += views
      }
    }

    topPosts.push({
      id: delivery.id,
      content: delivery.post.content,
      platform: delivery.platform,
      accountName: delivery.socialAccount.accountName,
      externalUrl: delivery.externalUrl,
      publishedAt: delivery.publishedAt ? delivery.publishedAt.toISOString() : null,
      likes,
      comments,
      shares,
      views,
      total: likes + comments + shares + views,
    })
  }

  topPosts.sort((a, b) => b.total - a.total)

  return {
    range,
    totals,
    days: Array.from(byDay.values()),
    platforms: Array.from(platformMap.values()).sort((a, b) => b.posts - a.posts),
    topPosts: topPosts.slice(0, 20),
  }
}
