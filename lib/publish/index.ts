import { getPublishAdapter } from './adapters'
import { resolveMedia } from './media-resolver'
import { ensureFreshToken } from './token'
import { PublishError, type PublishAccount, type PublishResult } from './types'

/**
 * Publishes one post through one connected account.
 *
 * The token is refreshed first when it is about to expire, then the media
 * references are resolved into something the provider can accept.
 */
export async function publishToAccount(
  account: PublishAccount,
  content: string,
  mediaReferences: string[],
  userId: string,
): Promise<PublishResult> {
  const adapter = getPublishAdapter(account.provider)
  if (!adapter) {
    throw new PublishError(
      `${account.provider} does not have a publishing adapter yet.`,
      'not_supported',
    )
  }

  const accessToken = await ensureFreshToken(account)
  const media = await resolveMedia(mediaReferences, userId)
  return adapter({ ...account, accessToken }, { content, media })
}

export { PublishError } from './types'
export type { PublishAccount, PublishResult } from './types'
