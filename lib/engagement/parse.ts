import type { EngagementMetrics } from './types'

/**
 * Reads a number out of a provider answer.
 *
 * Providers are not consistent: some send a number, some send a string, some
 * send nothing at all. A number that is not there stays missing rather than
 * becoming a zero, so the dashboard can say "not reported" instead of
 * "nobody reacted".
 */
export function toCount(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.max(0, Math.round(value)) : undefined
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return Math.max(0, Math.round(parsed))
  }
  return undefined
}

/** Which metric of the platform fills which of our fields. */
export type MetricNameMap = Partial<Record<keyof EngagementMetrics, string>>

/**
 * Reads the answers that Meta and Threads give: a list of metrics, each with
 * a list of values, of which the first one is the total.
 */
export function parseInsights(payload: unknown, map: MetricNameMap): EngagementMetrics {
  const entries = Array.isArray((payload as { data?: unknown[] })?.data)
    ? ((payload as { data?: unknown[] }).data as unknown[])
    : []

  const byName = new Map<string, number>()
  for (const entry of entries) {
    const record = entry as { name?: unknown; values?: { value?: unknown }[] }
    const name = typeof record?.name === 'string' ? record.name : ''
    const count = toCount(record?.values?.[0]?.value)
    if (!name || count === undefined) continue
    byName.set(name, count)
  }

  const metrics: EngagementMetrics = {}
  for (const [field, metricName] of Object.entries(map) as [keyof EngagementMetrics, string][]) {
    if (!metricName) continue
    const count = byName.get(metricName)
    if (count !== undefined) metrics[field] = count
  }
  return metrics
}

/** X reports the counters of one post under `public_metrics`. */
export function parseTweetMetrics(payload: unknown): EngagementMetrics {
  const record = payload as { data?: { public_metrics?: Record<string, unknown> } }
  const metrics = record?.data?.public_metrics
  if (!metrics) return {}

  const likes = toCount(metrics.like_count)
  const replies = toCount(metrics.reply_count)
  const retweets = toCount(metrics.retweet_count) ?? 0
  const quotes = toCount(metrics.quote_count) ?? 0
  const impressions = toCount(metrics.impression_count)

  const result: EngagementMetrics = {}
  if (likes !== undefined) result.likes = likes
  if (replies !== undefined) result.comments = replies
  result.shares = retweets + quotes
  if (impressions !== undefined) result.views = impressions
  return result
}

/** YouTube sends its counters as strings inside `statistics`. */
export function parseYouTubeStatistics(payload: unknown): EngagementMetrics {
  const record = payload as { items?: { statistics?: Record<string, unknown> }[] }
  const statistics = record?.items?.[0]?.statistics
  if (!statistics) return {}

  const metrics: EngagementMetrics = {}
  const views = toCount(statistics.viewCount)
  const likes = toCount(statistics.likeCount)
  const comments = toCount(statistics.commentCount)
  if (views !== undefined) metrics.views = views
  if (likes !== undefined) metrics.likes = likes
  if (comments !== undefined) metrics.comments = comments
  return metrics
}

/** Pinterest keeps the lifetime numbers under `pin_metrics.all_time`. */
export function parsePinAnalytics(payload: unknown): EngagementMetrics {
  const record = payload as { pin_metrics?: { all_time?: Record<string, unknown> } }
  const allTime = record?.pin_metrics?.all_time
  if (!allTime) return {}

  const metrics: EngagementMetrics = {}
  const reaction = toCount(allTime.reaction)
  const comment = toCount(allTime.comment)
  const impression = toCount(allTime.impression)
  const save = toCount(allTime.save)
  if (reaction !== undefined) metrics.likes = reaction
  else if (save !== undefined) metrics.likes = save
  if (comment !== undefined) metrics.comments = comment
  if (impression !== undefined) metrics.views = impression
  return metrics
}

/** Reddit answers with one entry per requested id. */
export function parseRedditInfo(payload: unknown): EngagementMetrics {
  const record = payload as { data?: Record<string, unknown>[] }
  const entry = record?.data?.[0]
  if (!entry) return {}

  const metrics: EngagementMetrics = {}
  const ups = toCount(entry.ups)
  const comments = toCount(entry.num_comments)
  if (ups !== undefined) metrics.likes = ups
  if (comments !== undefined) metrics.comments = comments
  return metrics
}

/** LinkedIn sums the reactions and the comments of a share. */
export function parseSocialActions(payload: unknown): EngagementMetrics {
  const record = payload as {
    likesSummary?: { totalLikes?: unknown; aggregatedTotalLikes?: unknown }
    commentsSummary?: { totalFirstLevelComments?: unknown; aggregatedTotalComments?: unknown }
  }
  if (!record?.likesSummary && !record?.commentsSummary) return {}

  const metrics: EngagementMetrics = {}
  const likes = toCount(record.likesSummary?.aggregatedTotalLikes) ?? toCount(record.likesSummary?.totalLikes)
  const comments =
    toCount(record.commentsSummary?.aggregatedTotalComments) ??
    toCount(record.commentsSummary?.totalFirstLevelComments)
  if (likes !== undefined) metrics.likes = likes
  if (comments !== undefined) metrics.comments = comments
  return metrics
}

/** TikTok answers with the videos that were asked about. */
export function parseTikTokVideos(payload: unknown): EngagementMetrics {
  const record = payload as { data?: { videos?: Record<string, unknown>[] } }
  const video = record?.data?.videos?.[0]
  if (!video) return {}

  const metrics: EngagementMetrics = {}
  const likes = toCount(video.like_count)
  const comments = toCount(video.comment_count)
  const shares = toCount(video.share_count)
  const views = toCount(video.view_count)
  if (likes !== undefined) metrics.likes = likes
  if (comments !== undefined) metrics.comments = comments
  if (shares !== undefined) metrics.shares = shares
  if (views !== undefined) metrics.views = views
  return metrics
}

/** Bluesky counts the reactions, the replies and the reposts of a post. */
export function parseBlueskyPost(payload: unknown): EngagementMetrics {
  const record = payload as {
    posts?: {
      likeCount?: unknown
      replyCount?: unknown
      repostCount?: unknown
      quoteCount?: unknown
      embed?: { views?: unknown }
    }[]
  }
  const post = record?.posts?.[0]
  if (!post) return {}

  const metrics: EngagementMetrics = {}
  const likes = toCount(post.likeCount)
  const comments = toCount(post.replyCount)
  const shares = (toCount(post.repostCount) ?? 0) + (toCount(post.quoteCount) ?? 0)
  const views = toCount(post.embed?.views)
  if (likes !== undefined) metrics.likes = likes
  if (comments !== undefined) metrics.comments = comments
  if (repostCountKnown(post)) metrics.shares = shares
  if (views !== undefined) metrics.views = views
  return metrics
}

function repostCountKnown(post: { repostCount?: unknown; quoteCount?: unknown }): boolean {
  return toCount(post.repostCount) !== undefined || toCount(post.quoteCount) !== undefined
}

/** Mastodon counts the favourites, the replies and the boosts. */
export function parseMastodonStatus(payload: unknown): EngagementMetrics {
  const record = payload as {
    favourites_count?: unknown
    replies_count?: unknown
    reblogs_count?: unknown
  }
  if (!record || typeof record !== 'object') return {}

  const metrics: EngagementMetrics = {}
  const likes = toCount(record.favourites_count)
  const comments = toCount(record.replies_count)
  const shares = toCount(record.reblogs_count)
  if (likes !== undefined) metrics.likes = likes
  if (comments !== undefined) metrics.comments = comments
  if (shares !== undefined) metrics.shares = shares
  return metrics
}

/** DEV.to counts the reactions and the comments of an article. */
export function parseDevArticle(payload: unknown): EngagementMetrics {
  const record = payload as { positive_reactions_count?: unknown; comments_count?: unknown }
  if (!record || typeof record !== 'object') return {}

  const metrics: EngagementMetrics = {}
  const likes = toCount(record.positive_reactions_count)
  const comments = toCount(record.comments_count)
  if (likes !== undefined) metrics.likes = likes
  if (comments !== undefined) metrics.comments = comments
  return metrics
}

/** Hashnode answers in GraphQL shape. */
export function parseHashnodePost(payload: unknown): EngagementMetrics {
  const record = payload as { data?: { post?: { reactionCount?: unknown; commentCount?: unknown } } }
  const post = record?.data?.post
  if (!post) return {}

  const metrics: EngagementMetrics = {}
  const likes = toCount(post.reactionCount)
  const comments = toCount(post.commentCount)
  if (likes !== undefined) metrics.likes = likes
  if (comments !== undefined) metrics.comments = comments
  return metrics
}

/** Lemmy answers with the post view. */
export function parseLemmyPost(payload: unknown): EngagementMetrics {
  const record = payload as { post?: { ups?: unknown; comments_count?: unknown } }
  const post = record?.post
  if (!post) return {}

  const metrics: EngagementMetrics = {}
  const likes = toCount(post.ups)
  const comments = toCount(post.comments_count)
  if (likes !== undefined) metrics.likes = likes
  if (comments !== undefined) metrics.comments = comments
  return metrics
}

/**
 * Facebook answers a plain post with its counters, when the insights of the
 * post are not readable.
 */
export function parseFacebookPost(payload: unknown): EngagementMetrics {
  const record = payload as {
    comments_count?: unknown
    shares?: { count?: unknown } | unknown
    reactions?: { summary?: { total_count?: unknown } }
  }
  if (!record || typeof record !== 'object') return {}

  const metrics: EngagementMetrics = {}
  const likes = toCount(record.reactions?.summary?.total_count)
  const comments = toCount(record.comments_count)
  const shares = toCount((record.shares as { count?: unknown })?.count)
  if (likes !== undefined) metrics.likes = likes
  if (comments !== undefined) metrics.comments = comments
  if (shares !== undefined) metrics.shares = shares
  return metrics
}

/** Adds two sets of counters without losing what is already known. */
export function mergeMetrics(a: EngagementMetrics, b: EngagementMetrics): EngagementMetrics {
  const merged: EngagementMetrics = { ...a }
  for (const [field, value] of Object.entries(b) as [keyof EngagementMetrics, number | undefined][]) {
    if (value !== undefined) merged[field] = value
  }
  return merged
}

/** Whether there is anything at all to show. */
export function hasMetrics(metrics: EngagementMetrics): boolean {
  return (
    metrics.likes !== undefined ||
    metrics.comments !== undefined ||
    metrics.shares !== undefined ||
    metrics.views !== undefined
  )
}
