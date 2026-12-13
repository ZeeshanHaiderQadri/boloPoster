import { refreshAccessToken } from '../oauth/exchange'
import { prisma } from '../prisma'
import { PublishError, type PublishAccount } from './types'

/** Refresh a little before the token actually expires. */
const EXPIRY_MARGIN_MS = 60_000

/** Whether a stored token is still usable or has to be refreshed first. */
export function isTokenFresh(expiresAt: Date | null, now = Date.now()): boolean {
  if (!expiresAt) return true
  return expiresAt.getTime() - now > EXPIRY_MARGIN_MS
}

/**
 * Returns a token that is valid right now, refreshing it through the
 * provider's own flow when the stored one is about to expire. Providers that
 * issue no refresh token need the account to be reconnected.
 */
export async function ensureFreshToken(account: PublishAccount): Promise<string> {
  if (isTokenFresh(account.expiresAt)) {
    return account.accessToken
  }

  if (!account.refreshToken) {
    throw new PublishError(
      'The connection expired. Reconnect the account to publish again.',
      'reconnect_required',
    )
  }

  const refreshed = await refreshAccessToken(account.provider, account.refreshToken)
  if (!refreshed) {
    throw new PublishError(
      'The connection expired. Reconnect the account to publish again.',
      'reconnect_required',
    )
  }

  await prisma.socialAccount.update({
    where: { id: account.id },
    data: {
      accessToken: refreshed.access_token,
      refreshToken: refreshed.refresh_token ?? account.refreshToken,
      expiresAt: refreshed.expires_at ? new Date(refreshed.expires_at * 1000) : null,
    },
  })

  return refreshed.access_token
}
