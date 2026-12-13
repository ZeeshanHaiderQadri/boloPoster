import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import {
  getAppOrigin,
  getOAuthClientConfig,
  OAUTH_STATE_COOKIE,
  oauthCookieOptions,
  parseOAuthState,
} from '../../../../lib/oauth/client'
import { resolveProviderCredentials } from '../../../../lib/oauth/credentials'
import {
  exchangeCodeForTokens,
  exchangeLongLivedToken,
  resolveAccounts,
} from '../../../../lib/oauth/exchange'
import { getProvider } from '../../../../lib/oauth/providers'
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
  const provider = getProvider(platform)
  if (!provider) return connectionsError(res, platform, 'unknown_platform')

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
    const credentials = await resolveProviderCredentials(platform)
    if (!credentials) {
      return connectionsError(res, platform, 'not_configured')
    }
    const config = getOAuthClientConfig(platform, origin, credentials)
    if (config.supportsPkce && !state.codeVerifier) {
      return connectionsError(res, platform, 'invalid_state')
    }

    const tokens = await exchangeCodeForTokens(platform, query.data.code, {
      origin,
      redirectUri: config.redirectUri,
      codeVerifier: state.codeVerifier,
      clientId: credentials.clientId,
      clientSecret: credentials.clientSecret,
    })

    // Facebook, Instagram and Threads hand out one hour tokens unless they
    // are exchanged for the long-lived variant.
    const longLived = provider.longLived
      ? await exchangeLongLivedToken(platform, tokens.access_token, { origin })
      : tokens

    const accessToken = longLived.access_token
    const expiresAt = longLived.expires_at ?? tokens.expires_at
    const scope = longLived.scope || tokens.scope

    // Threads uses the long-lived token itself as the refresh credential.
    const refreshToken = provider.refresh
      ? accessToken
      : longLived.refresh_token ?? tokens.refresh_token

    const accounts = await resolveAccounts(platform, accessToken, { expiresAt })
    const user = await getWorkspaceUser(req, res)

    for (const account of accounts) {
      const existing = await prisma.socialAccount.findUnique({
        where: {
          provider_providerAccountId: {
            provider: platform,
            providerAccountId: account.providerAccountId,
          },
        },
        select: { userId: true },
      })
      if (existing && existing.userId !== user.id) {
        throw new Error('Account belongs to another workspace')
      }

      await prisma.socialAccount.upsert({
        where: {
          provider_providerAccountId: {
            provider: platform,
            providerAccountId: account.providerAccountId,
          },
        },
        update: {
          accessToken: account.accessToken,
          refreshToken: refreshToken ?? null,
          expiresAt: expiresAt ? new Date(expiresAt * 1000) : null,
          tokenContext: account.tokenContext,
          pageId: account.pageId ?? null,
          scope,
          accountName: account.name ?? null,
          accountHandle: account.handle ?? null,
        },
        create: {
          userId: user.id,
          provider: platform,
          providerAccountId: account.providerAccountId,
          accessToken: account.accessToken,
          refreshToken: refreshToken ?? null,
          expiresAt: expiresAt ? new Date(expiresAt * 1000) : null,
          tokenContext: account.tokenContext,
          pageId: account.pageId ?? null,
          scope,
          accountName: account.name ?? null,
          accountHandle: account.handle ?? null,
        },
      })
    }

    return redirect(res, `/connections?connected=1&platform=${encodeURIComponent(platform)}&count=${accounts.length}`)
  } catch (error) {
    console.error('OAuth callback failed')
    const message = error instanceof Error ? error.message : ''
    if (message === 'Platform is not configured') {
      return connectionsError(res, platform, 'not_configured')
    }
    if (message === 'Unknown platform') {
      return connectionsError(res, platform, 'unknown_platform')
    }
    return connectionsError(res, platform, 'connection_failed')
  }
}
