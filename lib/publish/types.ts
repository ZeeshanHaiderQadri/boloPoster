export type PublishErrorCode =
  | 'publish_failed'
  | 'reconnect_required'
  | 'unsupported_media'
  | 'invalid_content'
  | 'not_supported'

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
