export type PublishErrorCode =
  | 'publish_failed'
  | 'reconnect_required'
  | 'unsupported_media'
  | 'invalid_content'
  | 'not_supported'
  /** The credential points at the bot itself, which can never be a target. */
  | 'bot_itself'
  /** The bot may not post in that chat yet. */
  | 'not_connected'
  /** The credential is valid but has not reached a chat yet. */
  | 'no_chats'

export class PublishError extends Error {
  readonly code: PublishErrorCode

  constructor(message: string, code: PublishErrorCode = 'publish_failed') {
    super(message)
    this.name = 'PublishError'
    this.code = code
  }
}

/** The connected account a post is published through. */
export interface PublishAccount {
  id: string
  provider: string
  providerAccountId: string
  accountName: string | null
  accountHandle: string | null
  accessToken: string
  refreshToken: string | null
  expiresAt: Date | null
  /** `user`, `page` or `instagram_business`. */
  tokenContext: string
  /** Facebook Page that backs a page or Instagram account. */
  pageId: string | null
  /** Settings of the connector, for example the instance or the channel. */
  config: Record<string, string>
}

/**
 * Media that is ready to send. Providers that fetch media themselves need a
 * publicly reachable `url`; providers that accept the bytes need `buffer`.
 */
export interface ResolvedMedia {
  url?: string
  buffer?: Buffer
  mimeType: string
  filename: string
}

export interface ResolvedPublishRequest {
  content: string
  media: ResolvedMedia[]
}

export interface PublishResult {
  externalId?: string
  externalUrl?: string
}

export type PublishAdapter = (
  account: PublishAccount,
  request: ResolvedPublishRequest,
) => Promise<PublishResult>
