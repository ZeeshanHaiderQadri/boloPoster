import { getProvider } from '../oauth/providers'
import { providerFetch } from '../publish/http'
import { resolveInstagramToken } from '../publish/instagram'
import {
  hasMetrics,
  mergeMetrics,
  parseBlueskyPost,
  parseDevArticle,
  parseFacebookPost,
  parseHashnodePost,
  parseInsights,
  parseLemmyPost,
  parseMastodonStatus,
  parsePinAnalytics,
  parseRedditInfo,
  parseSocialActions,
  parseTikTokVideos,
  parseTweetMetrics,
  parseYouTubeStatistics,
} from './parse'
import { unsupported, type EngagementAccount, type EngagementFetcher, type EngagementOutcome, type EngagementPost } from './types'

const GRAPH = 'https://graph.facebook.com/v18.0'

/**
 * A call that may fail. A platform that is down, or a token that lost its
 * permission, must not stop the other platforms from being read.
 */
type FetchResult<T> = { ok: true; data: T } | { ok: false; reason: string }

async function tryFetch<T>(
  url: string,
  request: Parameters<typeof providerFetch>[1],
): Promise<FetchResult<T>> {
  try {
    const { data } = await providerFetch<T>(url, request)
    return { ok: true, data }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The platform did not answer'
    return { ok: false, reason: message }
  }
}

/** A Graph API call, which takes the token in the query string. */
async function tryGraph<T>(
  url: string,
  token: string,
  platform: string,
): Promise<FetchResult<T>> {
  const target = new URL(url)
  target.searchParams.set('access_token', token)
  return tryFetch<T>(target.toString(), { platform })
}

function missingId(platform: string): EngagementOutcome {
  return unsupported(`${platform} did not record an id for this post, so there is nothing to read.`)
}

/** X answers with the counters of one post. */
const x: EngagementFetcher = async (account, post) => {
  if (!post.externalId) return missingId('X')
  const result = await tryFetch<{ data?: unknown }>(
    `https://api.x.com/2/tweets/${encodeURIComponent(post.externalId)}?tweet.fields=public_metrics`,
    { platform: 'X', token: account.accessToken },
  )
  if (!result.ok) return unsupported(result.reason)
  const metrics = parseTweetMetrics(result.data)
  return hasMetrics(metrics)
    ? { supported: true, metrics }
    : unsupported('X did not report any numbers for this post.')
}

/** Instagram keeps its numbers on the media object. */
const instagram: EngagementFetcher = async (account, post) => {
  if (!post.externalId) return missingId('Instagram')
  const token = await resolveInstagramToken(account)

  const insights = await tryGraph<unknown>(
    `${GRAPH}/${encodeURIComponent(post.externalId)}/insights?metric=likes,comments,shares,saved,reach,views`,
    token,
    'Instagram',
  )
  if (insights.ok) {
    const metrics = parseInsights(insights.data, {
      likes: 'likes',
      comments: 'comments',
      shares: 'shares',
      views: 'views',
    })
    if (hasMetrics(metrics)) return { supported: true, metrics }
  }

  // Some media types do not carry every metric, and then the whole call is
  // refused. The plain counters of the media are read instead.
  const fields = await tryGraph<unknown>(
    `${GRAPH}/${encodeURIComponent(post.externalId)}?fields=like_count,comments_count,shares_count,saved_count`,
    token,
    'Instagram',
  )
  if (fields.ok) {
    const record = fields.data as {
      like_count?: unknown
      comments_count?: unknown
      shares_count?: unknown
      saved_count?: unknown
    }
    const metrics: EngagementOutcome['metrics'] = {}
    if (record?.like_count !== undefined) metrics.likes = Number(record.like_count)
    if (record?.comments_count !== undefined) metrics.comments = Number(record.comments_count)
    if (record?.shares_count !== undefined) metrics.shares = Number(record.shares_count)
    if (record?.saved_count !== undefined && metrics.likes === undefined) metrics.likes = Number(record.saved_count)
    if (hasMetrics(metrics)) return { supported: true, metrics }
  }

  return unsupported(insights.ok ? 'Instagram did not report any numbers for this post.' : insights.reason)
}

/** Facebook keeps its numbers in the insights of the post. */
const facebook: EngagementFetcher = async (account, post) => {
  if (!post.externalId) return missingId('Facebook')
  const token = account.accessToken

  const insights = await tryGraph<unknown>(
    `${GRAPH}/${encodeURIComponent(post.externalId)}/insights?metric=post_reactions_by_type_total,post_impressions`,
    token,
    'Facebook',
  )
  if (insights.ok) {
    const metrics = parseInsights(insights.data, {
      likes: 'post_reactions_by_type_total',
      views: 'post_impressions',
    })
    if (hasMetrics(metrics)) return { supported: true, metrics }
  }

  const fields = await tryGraph<unknown>(
    `${GRAPH}/${encodeURIComponent(post.externalId)}?fields=comments_count,shares,reactions.summary.total_count`,
    token,
    'Facebook',
  )
  if (fields.ok) {
    const metrics = parseFacebookPost(fields.data)
    if (hasMetrics(metrics)) return { supported: true, metrics }
  }

  return unsupported(insights.ok ? 'Facebook did not report any numbers for this post.' : insights.reason)
}

/** Threads keeps its numbers in the insights of the media. */
const threads: EngagementFetcher = async (account, post) => {
  if (!post.externalId) return missingId('Threads')
  const result = await tryGraph<unknown>(
    `https://graph.threads.net/v1.0/${encodeURIComponent(post.externalId)}/insights?metric=views,likes,replies,reposts,quotes,shares`,
    account.accessToken,
    'Threads',
  )
  if (!result.ok) return unsupported(result.reason)
  const metrics = parseInsights(result.data, {
    views: 'views',
    likes: 'likes',
    comments: 'replies',
    shares: 'reposts',
  })
  return hasMetrics(metrics)
    ? { supported: true, metrics }
    : unsupported('Threads did not report any numbers for this post.')
}

/** TikTok counts the video that was published. */
const tiktok: EngagementFetcher = async (account, post) => {
  const videoId = post.externalId ?? videoIdFromUrl(post.externalUrl)
  if (!videoId) return missingId('TikTok')
  const result = await tryFetch<{ data?: { videos?: unknown[] } }>(
    'https://open.tiktokapis.com/v2/video/query/?fields=id,like_count,comment_count,share_count,view_count',
    {
      platform: 'TikTok',
      method: 'POST',
      token: account.accessToken,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filters: { video_ids: [videoId] } }),
    },
  )
  if (!result.ok) return unsupported(result.reason)
  const metrics = parseTikTokVideos(result.data)
  return hasMetrics(metrics)
    ? { supported: true, metrics }
    : unsupported('TikTok did not report any numbers for this video.')
}

/** TikTok puts the id of the video in the link. */
function videoIdFromUrl(url: string | null): string | null {
  if (!url) return null
  const match = /\/video\/(\d+)/.exec(url)
  return match?.[1] ?? null
}

/** YouTube keeps the counters of a video in its statistics. */
const youtube: EngagementFetcher = async (account, post) => {
  if (!post.externalId) return missingId('YouTube')
  const result = await tryFetch<{ items?: unknown[] }>(
    `https://youtube.googleapis.com/youtube/v3/videos?part=statistics&id=${encodeURIComponent(post.externalId)}`,
    { platform: 'YouTube', token: account.accessToken },
  )
  if (!result.ok) return unsupported(result.reason)
  const metrics = parseYouTubeStatistics(result.data)
  return hasMetrics(metrics)
    ? { supported: true, metrics }
    : unsupported('YouTube did not report any numbers for this video.')
}

/** Pinterest keeps the lifetime numbers of a pin in its analytics. */
const pinterest: EngagementFetcher = async (account, post) => {
  if (!post.externalId) return missingId('Pinterest')
  const result = await tryFetch<unknown>(
    `https://api.pinterest.com/v5/pins/${encodeURIComponent(post.externalId)}/analytics`,
    { platform: 'Pinterest', token: account.accessToken },
  )
  if (!result.ok) return unsupported(result.reason)
  const metrics = parsePinAnalytics(result.data)
  return hasMetrics(metrics)
    ? { supported: true, metrics }
    : unsupported('Pinterest did not report any numbers for this pin.')
}

/** Reddit keeps the counters of a submission in its info. */
const reddit: EngagementFetcher = async (account, post) => {
  const submissionId = post.externalId ?? redditIdFromUrl(post.externalUrl)
  if (!submissionId) return missingId('Reddit')
  const result = await tryFetch<unknown>(
    `https://oauth.reddit.com/api/info.json?id=t3_${encodeURIComponent(submissionId)}`,
    {
      platform: 'Reddit',
      token: account.accessToken,
      headers: { 'User-Agent': getProvider('reddit')?.userAgent ?? 'bolo-poster:local:1.0' },
    },
  )
  if (!result.ok) return unsupported(result.reason)
  const metrics = parseRedditInfo(result.data)
  return hasMetrics(metrics)
    ? { supported: true, metrics }
    : unsupported('Reddit did not report any numbers for this post.')
}

function redditIdFromUrl(url: string | null): string | null {
  if (!url) return null
  const match = /\/comments\/([a-z0-9]+)\//i.exec(url)
  return match?.[1] ?? null
}

/** LinkedIn sums the reactions and the comments of a share. */
const linkedin: EngagementFetcher = async (account, post) => {
  if (!post.externalId) return missingId('LinkedIn')
  const result = await tryFetch<unknown>(
    `https://api.linkedin.com/rest/socialActions/urn%3Ali%3AugcPost%3A${encodeURIComponent(post.externalId)}`,
    {
      platform: 'LinkedIn',
      token: account.accessToken,
      headers: {
        'LinkedIn-Version': '202601',
        'X-Restli-Protocol-Version': '2.0.0',
      },
    },
  )
  if (!result.ok) return unsupported(result.reason)
  const metrics = parseSocialActions(result.data)
  return hasMetrics(metrics)
    ? { supported: true, metrics }
    : unsupported('LinkedIn did not report any numbers for this post.')
}

/**
 * Bluesky keeps the counters of a post in its record. The session is opened
 * again, because only the account itself may read its own posts.
 */
const bluesky: EngagementFetcher = async (account, post) => {
  if (!post.externalId) return missingId('Bluesky')
  const handle = account.config.handle
  if (!handle) return unsupported('The Bluesky connection has no handle.')

  const session = await tryFetch<{ accessJwt?: string }>(
    'https://bsky.social/xrpc/com.atproto.server.createSession',
    {
      platform: 'Bluesky',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: handle, password: account.accessToken }),
    },
  )
  if (!session.ok || !session.data.accessJwt) {
    return unsupported(session.ok ? 'The Bluesky session could not be opened.' : session.reason)
  }

  const result = await tryFetch<unknown>('https://public.api.bsky.app/xrpc/app.bsky.feed.getPosts', {
    platform: 'Bluesky',
    method: 'POST',
    token: session.data.accessJwt,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uris: [post.externalId] }),
  })
  if (!result.ok) return unsupported(result.reason)
  const metrics = parseBlueskyPost(result.data)
  return hasMetrics(metrics)
    ? { supported: true, metrics }
    : unsupported('Bluesky did not report any numbers for this post.')
}

/** Mastodon keeps the counters of a status on the status itself. */
const mastodon: EngagementFetcher = async (account, post) => {
  if (!post.externalId) return missingId('Mastodon')
  const instance = account.config.instance
  if (!instance) return unsupported('The Mastodon connection has no instance.')

  const result = await tryFetch<unknown>(
    `https://${instance}/api/v1/statuses/${encodeURIComponent(post.externalId)}`,
    { platform: 'Mastodon', token: account.accessToken },
  )
  if (!result.ok) return unsupported(result.reason)
  const metrics = parseMastodonStatus(result.data)
  return hasMetrics(metrics)
    ? { supported: true, metrics }
    : unsupported('Mastodon did not report any numbers for this post.')
}

/** DEV.to keeps the counters of an article on the article. */
const devto: EngagementFetcher = async (account, post) => {
  if (!post.externalId) return missingId('DEV.to')
  const result = await tryFetch<unknown>(
    `https://dev.to/api/articles/${encodeURIComponent(post.externalId)}`,
    { platform: 'DEV.to', headers: { 'api-key': account.accessToken } },
  )
  if (!result.ok) return unsupported(result.reason)
  const metrics = parseDevArticle(result.data)
  return hasMetrics(metrics)
    ? { supported: true, metrics }
    : unsupported('DEV.to did not report any numbers for this article.')
}

/** Hashnode answers in GraphQL shape. */
const hashnode: EngagementFetcher = async (account, post) => {
  if (!post.externalId) return missingId('Hashnode')
  const result = await tryFetch<unknown>('https://gql.hashnode.com/', {
    platform: 'Hashnode',
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: account.accessToken },
    body: JSON.stringify({
      query: `query Post($id: String!) { post(id: $id) { id reactionCount commentCount } }`,
      variables: { id: post.externalId },
    }),
  })
  if (!result.ok) return unsupported(result.reason)
  const metrics = parseHashnodePost(result.data)
  return hasMetrics(metrics)
    ? { supported: true, metrics }
    : unsupported('Hashnode did not report any numbers for this post.')
}

/** Lemmy keeps the counters of a post on the post itself. */
const lemmy: EngagementFetcher = async (account, post) => {
  if (!post.externalId) return missingId('Lemmy')
  const instance = account.config.instance
  const username = account.config.username
  if (!instance || !username) return unsupported('The Lemmy connection has no instance or user name.')

  const login = await tryFetch<{ jwt?: string }>(`https://${instance}/api/user/login`, {
    platform: 'Lemmy',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username_or_email: username, password: account.accessToken }),
  })
  if (!login.ok || !login.data.jwt) {
    return unsupported(login.ok ? 'The Lemmy session could not be opened.' : login.reason)
  }

  const result = await tryFetch<unknown>(`https://${instance}/api/post?id=${encodeURIComponent(post.externalId)}`, {
    platform: 'Lemmy',
    token: login.data.jwt,
  })
  if (!result.ok) return unsupported(result.reason)
  const metrics = parseLemmyPost(result.data)
  return hasMetrics(metrics)
    ? { supported: true, metrics }
    : unsupported('Lemmy did not report any numbers for this post.')
}

/**
 * The platforms that have no numbers to give.
 *
 * A bot may read a message it sent, but Telegram does not tell a bot how many
 * people read a message. Discord cannot read reactions on a message either.
 */
const NO_COUNTERS: Record<string, string> = {
  telegram: 'Telegram does not tell a bot how many people read a message, so there are no numbers to show.',
  discord: 'Discord does not let a bot read the reactions on a message.',
  wordpress: 'WordPress does not publish the counters of a post.',
  dribbble: 'Dribbble does not publish the counters of a shot.',
}

const NO_COUNTER_FETCHER: EngagementFetcher = async (account) =>
  unsupported(NO_COUNTERS[account.provider] ?? `${account.provider} does not publish any counters.`)

export const ENGAGEMENT_FETCHERS: Record<string, EngagementFetcher> = {
  x,
  instagram,
  facebook,
  linkedin,
  threads,
  tiktok,
  youtube,
  pinterest,
  reddit,
  bluesky,
  mastodon,
  devto,
  hashnode,
  lemmy,
  telegram: NO_COUNTER_FETCHER,
  discord: NO_COUNTER_FETCHER,
  wordpress: NO_COUNTER_FETCHER,
  dribbble: NO_COUNTER_FETCHER,
}

export function getEngagementFetcher(provider: string): EngagementFetcher | undefined {
  return ENGAGEMENT_FETCHERS[provider.toLocaleLowerCase()]
}

/**
 * Reads the numbers of one delivery and, when the platform answers only part
 * of the question, keeps what it did answer.
 */
export async function readEngagement(
  account: EngagementAccount,
  post: EngagementPost,
): Promise<EngagementOutcome> {
  const fetcher = getEngagementFetcher(account.provider)
  if (!fetcher) {
    return unsupported(`${account.provider} does not publish any counters.`)
  }
  try {
    return await fetcher(account, post)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The platform could not be reached'
    return unsupported(message)
  }
}

export { mergeMetrics }
