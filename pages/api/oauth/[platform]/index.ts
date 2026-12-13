import { randomUUID } from 'node:crypto'
import type { NextApiRequest, NextApiResponse } from 'next'
import {
  createPkcePair,
  generateAuthorizationUrl,
  getAppOrigin,
  getOAuthClientConfig,
  getPlatformConfigurationStatus,
  OAUTH_STATE_COOKIE,
  OAUTH_STATE_MAX_AGE_SECONDS,
  oauthCookieOptions,
  serializeOAuthState,
} from '../../../../lib/oauth/client'
import { platformSchema, sanitizeReturnTo } from '../../../../lib/validation'

function redirect(res: NextApiResponse, location: string): void {
  res.status(302).setHeader('Location', location).setHeader('Cache-Control', 'no-store').end()
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const parsedPlatform = platformSchema.safeParse(req.query.platform)
  if (!parsedPlatform.success) return res.status(400).json({ error: 'Invalid platform' })
  const platform = parsedPlatform.data
  const status = getPlatformConfigurationStatus(platform)
  if (!status.supported) {
    return redirect(res, `/connections?error=unknown_platform&platform=${encodeURIComponent(platform)}`)
  }
  if (!status.configured) {
    return redirect(res, `/connections?error=not_configured&platform=${encodeURIComponent(platform)}`)
  }

  try {
    const origin = getAppOrigin(req)
    const config = getOAuthClientConfig(platform, origin)
    const state = randomUUID()
    const pkce = config.supportsPkce ? createPkcePair() : null
    const authorizationUrl = generateAuthorizationUrl(platform, {
      origin,
      state,
      codeChallenge: pkce?.codeChallenge,
    })
    const value = serializeOAuthState({
      state,
      platform,
      returnTo: sanitizeReturnTo(req.query.returnTo),
      expiresAt: Date.now() + OAUTH_STATE_MAX_AGE_SECONDS * 1000,
      codeVerifier: pkce?.codeVerifier,
    })
    const options = oauthCookieOptions(origin)
    const cookie = [
      `${OAUTH_STATE_COOKIE}=${value}`,
      'HttpOnly',
      'Path=/',
      `Max-Age=${options.maxAge}`,
      'SameSite=Lax',
      ...(options.secure ? ['Secure'] : []),
    ].join('; ')

    res.setHeader('Set-Cookie', cookie)
    return redirect(res, authorizationUrl)
  } catch (error) {
    console.error('OAuth initiation failed')
    return redirect(res, `/connections?error=configuration_failed&platform=${encodeURIComponent(platform)}`)
  }
}
