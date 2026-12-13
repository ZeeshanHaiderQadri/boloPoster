import { createHash } from 'node:crypto'
import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import {
  getAppOrigin,
  getOAuthClientConfig,
  OAUTH_STATE_COOKIE,
  oauthCookieOptions,
  parseOAuthState,
} from '../../../../lib/oauth/client'
import { exchangeCodeForTokens, getAccountInfo } from '../../../../lib/oauth/exchange'
import { prisma } from '../../../../lib/prisma'
import { platformSchema } from '../../../../lib/validation'
import { getWorkspaceUser } from '../../../../lib/workspace'

const callbackQuerySchema = z.object({
  code: z.string().min(1).max(2048).optional(),
  state: z.string().min(16).max(256).optional(),
  error: z.string().max(200).optional(),
})

function redirect(res: NextApiResponse, location: string): void {
  res.status(302).setHeader('Location', location).setHeader('Cache-Control', 'no-store').end()
}

function connectionsError(res: NextApiResponse, platform: string, reason: string): void {
  redirect(res, `/connections?error=${encodeURIComponent(reason)}&platform=${encodeURIComponent(platform)}`)
}

function readCookie(request: NextApiRequest, name: string): string | null {
  for (const part of request.headers.cookie?.split(';') ?? []) {
    const separator = part.indexOf('=')
    if (separator < 0) continue
    if (part.slice(0, separator).trim() === name) return part.slice(separator + 1).trim()
  }
  return null
}

function clearStateCookie(res: NextApiResponse, secure: boolean): void {
  res.setHeader('Set-Cookie', [
    `${OAUTH_STATE_COOKIE}=`,
    'HttpOnly',
    'Path=/',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    'SameSite=Lax',
    ...(secure ? ['Secure'] : []),
  ].join('; '))
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const parsedPlatform = platformSchema.safeParse(req.query.platform)
  if (!parsedPlatform.success) return res.status(400).json({ error: 'Invalid platform' })
  const platform = parsedPlatform.data
  const query = callbackQuerySchema.safeParse(req.query)
  const rawState = readCookie(req, OAUTH_STATE_COOKIE)
  const state = rawState ? parseOAuthState(rawState) : null

  let secureCookie = false
  try {
    secureCookie = oauthCookieOptions(getAppOrigin(req)).secure
  } catch {
    // A relative error redirect remains safe even with an invalid APP_URL.
  }
  clearStateCookie(res, secureCookie)

  if (
    !query.success ||
    !state ||
    state.platform !== platform ||
    !query.data.state ||
    state.state !== query.data.state ||
    state.expiresAt <= Date.now()
  ) {
    return connectionsError(res, platform, 'invalid_state')
  }

  if (query.data.error || !query.data.code) {
    return connectionsError(res, platform, query.data.error ? 'access_denied' : 'invalid_callback')
  }

  try {
    const origin = getAppOrigin(req)
    const config = getOAuthClientConfig(platform, origin)
    if (config.supportsPkce && !state.codeVerifier) {
      return connectionsError(res, platform, 'invalid_state')
    }

    const tokens = await exchangeCodeForTokens(platform, query.data.code, {
      origin,
      redirectUri: config.redirectUri,
      codeVerifier: state.codeVerifier,
    })

    let accountInfo: { id: string; name?: string; handle?: string } | null = null
    try {
      accountInfo = await getAccountInfo(platform, tokens.access_token)
    } catch {
      // A deterministic fallback is safe only because token exchange already succeeded.
    }

    const stableCredential = tokens.refresh_token ?? tokens.access_token
    const providerAccountId = accountInfo?.id ?? `local-${createHash('sha256')
      .update(`${platform}\0${stableCredential}`)
      .digest('hex')}`
    const user = await getWorkspaceUser(req, res)
    const existing = await prisma.account.findUnique({
      where: { provider_providerAccountId: { provider: platform, providerAccountId } },
      select: { userId: true },
    })
    if (existing && existing.userId !== user.id) {
      throw new Error('Account belongs to another workspace')
    }

    await prisma.account.upsert({
      where: { provider_providerAccountId: { provider: platform, providerAccountId } },
      update: {
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token,
        expires_at: tokens.expires_at ?? null,
        token_type: tokens.token_type,
        scope: tokens.scope,
        account_id: providerAccountId,
        account_name: accountInfo?.name ?? null,
        account_handle: accountInfo?.handle ?? null,
      },
      create: {
        userId: user.id,
        provider: platform,
        providerAccountId,
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token,
        expires_at: tokens.expires_at,
        token_type: tokens.token_type,
        scope: tokens.scope,
        account_id: providerAccountId,
        account_name: accountInfo?.name,
        account_handle: accountInfo?.handle,
      },
    })

    return redirect(res, `/connections?connected=1&platform=${encodeURIComponent(platform)}`)
  } catch (error) {
    console.error('OAuth callback failed')
    const message = error instanceof Error ? error.message : ''
    return connectionsError(res, platform, message === 'Platform is not configured' ? 'not_configured' : 'connection_failed')
  }
}
