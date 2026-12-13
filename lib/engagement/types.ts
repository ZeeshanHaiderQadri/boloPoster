/**
 * The numbers a platform reports about one published post.
 *
 * Every platform calls them something different — reactions, saves, reposts,
 * upvotes — so they are read into the same four fields here.
 */
export interface EngagementMetrics {
  likes?: number
  comments?: number
  shares?: number
  views?: number
}

export interface EngagementOutcome {
  /** Whether the platform could be asked at all. */
  supported: boolean
  metrics: EngagementMetrics
  /** Why the numbers are missing, in words a person can act on. */
  reason?: string
}

/** The connected account the numbers are read through. */
export interface EngagementAccount {
  provider: string
  providerAccountId: string
  accountHandle: string | null
  accessToken: string
  /** Facebook Page that backs a page or an Instagram account. */
  pageId: string | null
  /** Settings of the connector: the instance, the channel, the handle. */
  config: Record<string, string>
}

/** The published post the numbers are about. */
export interface EngagementPost {
  /** The id the platform gave the post. */
  externalId: string | null
  /** The link to the post, which carries the id on some platforms. */
  externalUrl: string | null
}

export type EngagementFetcher = (
  account: EngagementAccount,
  post: EngagementPost,
) => Promise<EngagementOutcome>

/** A platform that has no numbers to give, with the reason in plain words. */
export function unsupported(reason: string): EngagementOutcome {
  return { supported: false, metrics: {}, reason }
}
