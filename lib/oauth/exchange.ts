import { getOAuthClientConfig, type OAuthTokens } from './client'
import { getProvider, type OAuthPlatformId } from './providers'

interface TokenRequestOptions {
  origin?: string
  redirectUri?: string
  codeVerifier?: string
  /** Credentials of the provider app, when they are not the environment ones. */
  clientId?: string
  clientSecret?: string
}

export interface ResolvedAccount {
  providerAccountId: string
  name?: string
  handle?: string
  /** Token used for API calls on behalf of this account. */
  accessToken: string
  tokenContext: 'user' | 'page' | 'instagram_business'
  pageId?: string
  expiresAt?: number
}

function parseTokenResponse(text: string): Record<string, unknown> {
  if (!text) return {}
  try {
    const parsed: unknown = JSON.parse(text)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>
    throw new Error('Invalid token response')
  } catch {
    const values: Record<string, unknown> = {}
    new URLSearchParams(text).forEach((value, key) => {
      values[key] = value
    })
    return values
  }
}

function normalizeTokens(data: Record<string, unknown>, previousRefreshToken?: string): OAuthTokens {
  if (typeof data.access_token !== 'string' || !data.access_token.trim()) {
    throw new Error('Token response did not include an access token')
  }

  const rawExpiry = data.expires_in
  const expiresIn = typeof rawExpiry === 'number' || typeof rawExpiry === 'string' ? Number(rawExpiry) : undefined
  const scope = typeof data.scope === 'string' ? data.scope : Array.isArray(data.scope) ? data.scope.join(' ') : ''

  return {
    access_token: data.access_token,
    refresh_token: typeof data.refresh_token === 'string' && data.refresh_token
      ? data.refresh_token
      : previousRefreshToken,
    expires_at: expiresIn !== undefined && Number.isFinite(expiresIn) && expiresIn > 0
      ? Math.floor(Date.now() / 1000) + Math.floor(expiresIn)
      : undefined,
    token_type: typeof data.token_type === 'string' && data.token_type ? data.token_type : 'Bearer',
    scope,
  }
}

function providerUserAgent(platform: string): string | undefined {
  return getProvider(platform)?.userAgent
}

async function requestTokens(
  platform: string,
  params: URLSearchParams,
  options: TokenRequestOptions,
  operation: 'exchange' | 'refresh',
  previousRefreshToken?: string
): Promise<OAuthTokens> {
  const config = getOAuthClientConfig(platform, options.origin)
  const clientId = options.clientId ?? config.clientId
  const clientSecret = options.clientSecret ?? config.clientSecret
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/x-www-form-urlencoded',
  }
  const userAgent = providerUserAgent(platform)
  if (userAgent) headers['User-Agent'] = userAgent

  if (config.tokenAuthMethod === 'basic') {
    headers.Authorization = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`
  } else {
    params.set(config.clientParam, clientId)
    params.set('client_secret', clientSecret)
  }

  if (options.redirectUri) params.set('redirect_uri', options.redirectUri)
  if (options.codeVerifier) params.set('code_verifier', options.codeVerifier)

  let response: Response
  try {
    response = await fetch(config.tokenUrl, {
      method: 'POST',
      headers,
      body: params.toString(),
      signal: AbortSignal.timeout(15_000),
      cache: 'no-store',
    })
  } catch {
    throw new Error(`Token ${operation} request failed`)
  }

  const text = await response.text()
  if (!response.ok) throw new Error(`Token ${operation} failed with status ${response.status}`)
  return normalizeTokens(parseTokenResponse(text), previousRefreshToken)
}

export async function exchangeCodeForTokens(
  platform: string,
  code: string,
  options: TokenRequestOptions = {}
): Promise<OAuthTokens> {
  const config = getOAuthClientConfig(platform, options.origin)
  const params = new URLSearchParams({
    code,
    grant_type: 'authorization_code',
    redirect_uri: options.redirectUri ?? config.redirectUri,
  })
  return requestTokens(platform, params, options, 'exchange')
}

/**
 * Exchanges a short-lived token for the long-lived variant Meta and Threads
 * issue. Facebook, Instagram and Threads hand out one hour tokens by default,
 * so this exchange is what makes a connection usable beyond the first hour.
 */
export async function exchangeLongLivedToken(
  platform: string,
  accessToken: string,
  options: TokenRequestOptions = {}
): Promise<OAuthTokens> {
  const definition = getProvider(platform)
  if (!definition?.longLived) {
    return { access_token: accessToken, token_type: 'Bearer', scope: '' }
  }

  const config = getOAuthClientConfig(platform, options.origin)
  const url = new URL(definition.longLived.url)
  url.searchParams.set('grant_type', definition.longLived.grantType)
  url.searchParams.set('client_secret', config.clientSecret)
  url.searchParams.set('access_token', accessToken)

  const headers: Record<string, string> = { Accept: 'application/json' }
  const userAgent = definition.userAgent
  if (userAgent) headers['User-Agent'] = userAgent

  let response: Response
  try {
    response = await fetch(url, { headers, signal: AbortSignal.timeout(15_000), cache: 'no-store' })
  } catch {
    throw new Error('Long-lived token exchange failed')
  }

  const text = await response.text()
  if (!response.ok) throw new Error(`Long-lived token exchange failed with status ${response.status}`)
  return normalizeTokens(parseTokenResponse(text))
}

/**
 * Refreshes an access token using the provider's own refresh flow.
 * Facebook and Instagram issue no refresh token — their long-lived token
 * simply expires and the account has to be reconnected.
 */
export async function refreshAccessToken(
  platform: string,
  refreshToken: string,
  options: TokenRequestOptions = {}
): Promise<OAuthTokens | null> {
  const definition = getProvider(platform)
  if (!definition) return null

  if (definition.refresh) {
    const url = new URL(definition.refresh.url)
    url.searchParams.set('grant_type', definition.refresh.grantType)
    url.searchParams.set('access_token', refreshToken)

    const headers: Record<string, string> = { Accept: 'application/json' }
    const userAgent = definition.userAgent
    if (userAgent) headers['User-Agent'] = userAgent

    let response: Response
    try {
      response = await fetch(url, { headers, signal: AbortSignal.timeout(15_000), cache: 'no-store' })
    } catch {
      throw new Error('Token refresh request failed')
    }
    const text = await response.text()
    if (!response.ok) throw new Error(`Token refresh failed with status ${response.status}`)
    return normalizeTokens(parseTokenResponse(text), refreshToken)
  }

  if (platform === 'facebook' || platform === 'instagram') return null

  const params = new URLSearchParams({
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  })
  return requestTokens(platform, params, options, 'refresh', refreshToken)
}

async function fetchProviderJson(url: string, headers: Record<string, string>): Promise<Record<string, unknown>> {
  let response: Response
  try {
    response = await fetch(url, { headers, signal: AbortSignal.timeout(15_000), cache: 'no-store' })
  } catch {
    throw new Error('Provider account request failed')
  }
  const text = await response.text()
  if (!response.ok) throw new Error(`Provider account request failed with status ${response.status}`)
  try {
    const parsed: unknown = JSON.parse(text)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid account response')
    return parsed as Record<string, unknown>
  } catch {
    throw new Error('Provider account response was invalid')
  }
}

function objectValue(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
}

function stringValue(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === 'string' && value.length > 0)
}

function firstArrayObject(value: unknown): Record<string, unknown> | null {
  return Array.isArray(value) ? objectValue(value[0]) : null
}

function arrayObjects(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return []
  return value.map((entry) => objectValue(entry)).filter((entry): entry is Record<string, unknown> => entry !== null)
}

async function resolveUserAccount(
  platform: OAuthPlatformId,
  accessToken: string,
  apiUrl: string,
  headers: Record<string, string>,
  expiresAt: number | undefined,
): Promise<ResolvedAccount> {
  switch (platform) {
    case 'x': {
      const data = await fetchProviderJson(`${apiUrl}/users/me`, headers)
      const user = objectValue(data.data)
      const id = stringValue(user?.id)
      if (!id) throw new Error('Provider account response did not include an id')
      return {
        providerAccountId: id,
        name: stringValue(user?.name),
        handle: stringValue(user?.username),
        accessToken,
        tokenContext: 'user',
        expiresAt,
      }
    }
    case 'threads': {
      const data = await fetchProviderJson(`${apiUrl}/me?fields=id,username`, headers)
      const id = stringValue(data.id)
      if (!id) throw new Error('Provider account response did not include an id')
      return {
        providerAccountId: id,
        name: stringValue(data.username),
        handle: stringValue(data.username),
        accessToken,
        tokenContext: 'user',
        expiresAt,
      }
    }
    case 'tiktok': {
      const data = await fetchProviderJson(`${apiUrl}/v2/user/info/`, headers)
      const user = objectValue(objectValue(data.data)?.user) ?? objectValue(data.user)
      const id = stringValue(user?.open_id, user?.user_id, user?.union_id, data.open_id)
      if (!id) throw new Error('Provider account response did not include an id')
      return {
        providerAccountId: id,
        name: stringValue(user?.display_name),
        handle: stringValue(user?.username),
        accessToken,
        tokenContext: 'user',
        expiresAt,
      }
    }
    case 'youtube': {
      const data = await fetchProviderJson(`${apiUrl}/channels?part=snippet&mine=true`, headers)
      const channel = firstArrayObject(data.items)
      const snippet = objectValue(channel?.snippet)
      const id = stringValue(channel?.id)
      if (!id) throw new Error('Provider account response did not include an id')
      return {
        providerAccountId: id,
        name: stringValue(snippet?.title, snippet?.channelTitle),
        handle: stringValue(snippet?.customUrl),
        accessToken,
        tokenContext: 'user',
        expiresAt,
      }
    }
    case 'linkedin': {
      const profile = await fetchProviderJson(`${apiUrl}/userinfo`, headers)
      let id = stringValue(profile.sub)
      let name = stringValue(profile.name)
      let handle = stringValue(profile.vanityName)

      // The OIDC profile carries the identity; /v2/me carries the member id
      // that LinkedIn expects as the author of a post.
      try {
        const member = await fetchProviderJson(`${apiUrl}/me`, headers)
        id = stringValue(member.id, member.sub) ?? id
        const first = stringValue(member.firstName, member.localizedFirstName)
        const last = stringValue(member.lastName, member.localizedLastName)
        const memberName = first && last ? `${first} ${last}` : first
        name = name ?? memberName
        handle = stringValue(member.publicIdentifier, member.vanityName) ?? handle
      } catch {
        // /v2/me needs the member profile product; the OIDC id is enough to store.
      }

      if (!id) throw new Error('Provider account response did not include an id')
      return { providerAccountId: id, name, handle, accessToken, tokenContext: 'user', expiresAt }
    }
    case 'pinterest': {
      const data = await fetchProviderJson(`${apiUrl}/user_account`, headers)
      const id = stringValue(data.id, data.account_id)
      if (!id) throw new Error('Provider account response did not include an id')
      return {
        providerAccountId: id,
        name: stringValue(data.business_account_name, data.name),
        handle: stringValue(data.username),
        accessToken,
        tokenContext: 'user',
        expiresAt,
      }
    }
    case 'reddit': {
      const data = await fetchProviderJson(`${apiUrl}/api/v1/me`, headers)
      const id = stringValue(data.id)
      if (!id) throw new Error('Provider account response did not include an id')
      return {
        providerAccountId: id,
        name: stringValue(data.name),
        handle: stringValue(data.name),
        accessToken,
        tokenContext: 'user',
        expiresAt,
      }
    }
    default:
      throw new Error('Unknown platform')
  }
}

/** Facebook accounts are Pages; each Page the user can post to is a target. */
async function resolvePageAccounts(
  accessToken: string,
  apiUrl: string,
  headers: Record<string, string>,
  expiresAt: number | undefined,
): Promise<ResolvedAccount[]> {
  const data = await fetchProviderJson(
    `${apiUrl}/me/accounts?fields=name,access_token,tasks&access_token=${encodeURIComponent(accessToken)}`,
    headers,
  )
  const pages = arrayObjects(data.data).filter((page) => typeof page.access_token === 'string' && page.access_token)
  if (!pages.length) {
    throw new Error('No Facebook Page with publishing access was found for this account')
  }
  return pages.map((page) => ({
    providerAccountId: String(page.id),
    name: stringValue(page.name),
    accessToken: String(page.access_token),
    tokenContext: 'page' as const,
    pageId: String(page.id),
    expiresAt,
  }))
}

/** Instagram accounts are professional accounts linked to a Facebook Page. */
async function resolveInstagramAccounts(
  accessToken: string,
  apiUrl: string,
  headers: Record<string, string>,
  expiresAt: number | undefined,
): Promise<ResolvedAccount[]> {
  const data = await fetchProviderJson(
    `${apiUrl}/me/accounts?fields=name,access_token,instagram_business_account&access_token=${encodeURIComponent(accessToken)}`,
    headers,
  )
  const pages = arrayObjects(data.data).filter((page) => {
    const ig = objectValue(page.instagram_business_account)
    return ig && typeof ig.id === 'string' && ig.id
  })
  if (!pages.length) {
    throw new Error('No Instagram professional account linked to a Facebook Page was found')
  }

  const accounts: ResolvedAccount[] = []
  for (const page of pages) {
    const ig = objectValue(page.instagram_business_account)!
    const igId = String(ig.id)
    let username: string | undefined
    let displayName: string | undefined
    try {
      const profile = await fetchProviderJson(
        `${apiUrl}/${encodeURIComponent(igId)}?fields=username,name`,
        { ...headers, Authorization: `Bearer ${String(page.access_token)}` },
      )
      username = stringValue(profile.username)
      displayName = stringValue(profile.name)
    } catch {
      // The Instagram id is enough to identify the account even without a profile read.
    }
    accounts.push({
      providerAccountId: igId,
      name: displayName ?? username,
      handle: username,
      accessToken: String(page.access_token),
      tokenContext: 'instagram_business',
      pageId: String(page.id),
      expiresAt,
    })
  }
  return accounts
}

/**
 * Resolves the accounts a token belongs to. Meta returns one entry per
 * Page (Facebook) or per linked professional account (Instagram); the other
 * providers return exactly one.
 */
export async function resolveAccounts(
  platform: string,
  accessToken: string,
  options: { expiresAt?: number } = {}
): Promise<ResolvedAccount[]> {
  const normalized = platform as OAuthPlatformId
  const definition = getProvider(normalized)
  if (!definition) throw new Error('Unknown platform')

  const config = getOAuthClientConfig(platform)
  const headers: Record<string, string> = { Authorization: `Bearer ${accessToken}` }
  const userAgent = definition.userAgent
  if (userAgent) headers['User-Agent'] = userAgent

  if (definition.accountStrategy === 'page') {
    return resolvePageAccounts(accessToken, config.apiUrl, headers, options.expiresAt)
  }
  if (definition.accountStrategy === 'instagram_business') {
    return resolveInstagramAccounts(accessToken, config.apiUrl, headers, options.expiresAt)
  }
  const account = await resolveUserAccount(
    normalized,
    accessToken,
    config.apiUrl,
    headers,
    options.expiresAt,
  )
  return [account]
}
