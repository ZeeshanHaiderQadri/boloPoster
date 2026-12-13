import { getOAuthClientConfig, type OAuthTokens } from './client'

interface TokenRequestOptions {
  origin?: string
  redirectUri?: string
  codeVerifier?: string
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

async function requestTokens(
  platform: string,
  params: URLSearchParams,
  options: TokenRequestOptions,
  operation: 'exchange' | 'refresh',
  previousRefreshToken?: string
): Promise<OAuthTokens> {
  const config = getOAuthClientConfig(platform, options.origin)
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/x-www-form-urlencoded',
  }

  if (config.useBasicAuth) {
    headers.Authorization = `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64')}`
  } else {
    params.set('client_id', config.clientId)
    params.set('client_secret', config.clientSecret)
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

export async function refreshAccessToken(
  platform: string,
  refreshToken: string,
  options: TokenRequestOptions = {}
): Promise<OAuthTokens> {
  const params = new URLSearchParams({
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  })
  return requestTokens(platform, params, options, 'refresh', refreshToken)
}

async function fetchAccountJson(url: string, headers: Record<string, string>): Promise<Record<string, unknown>> {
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

export async function getAccountInfo(
  platform: string,
  accessToken: string
): Promise<{ id: string; name?: string; handle?: string }> {
  const config = getOAuthClientConfig(platform)
  const headers: Record<string, string> = { Authorization: `Bearer ${accessToken}` }
  let id: string | undefined
  let name: string | undefined
  let handle: string | undefined

  switch (platform) {
    case 'x': {
      const data = await fetchAccountJson(`${config.apiUrl}/users/me`, headers)
      const user = objectValue(data.data)
      id = stringValue(user?.id)
      name = stringValue(user?.name)
      handle = stringValue(user?.username)
      break
    }
    case 'instagram': {
      const data = await fetchAccountJson(`${config.apiUrl}/me?fields=id,username`, headers)
      id = stringValue(data.id)
      name = stringValue(data.username)
      handle = stringValue(data.username)
      break
    }
    case 'linkedin': {
      const data = await fetchAccountJson(`${config.apiUrl}/me`, headers)
      id = stringValue(data.id, data.sub)
      name = stringValue(
        data.localizedFirstName && data.localizedLastName
          ? `${data.localizedFirstName} ${data.localizedLastName}`
          : data.localizedFirstName,
        data.name
      )
      handle = stringValue(data.publicIdentifier, data.vanityName)
      break
    }
    case 'threads': {
      const data = await fetchAccountJson(`${config.apiUrl}/me?fields=id,username`, headers)
      id = stringValue(data.id)
      name = stringValue(data.username)
      handle = stringValue(data.username)
      break
    }
    case 'tiktok': {
      const data = await fetchAccountJson(`${config.apiUrl}/v2/user/info/`, headers)
      const user = objectValue(objectValue(data.data)?.user) ?? objectValue(data.user)
      id = stringValue(user?.open_id, user?.user_id, user?.union_id)
      name = stringValue(user?.display_name)
      handle = stringValue(user?.username)
      break
    }
    case 'youtube': {
      const data = await fetchAccountJson(`${config.apiUrl}/channels?part=snippet&mine=true`, headers)
      const channel = firstArrayObject(data.items)
      const snippet = objectValue(channel?.snippet)
      id = stringValue(channel?.id)
      name = stringValue(snippet?.title, snippet?.channelTitle)
      handle = stringValue(snippet?.customUrl)
      break
    }
    case 'facebook': {
      const data = await fetchAccountJson(`${config.apiUrl}/me?fields=id,name,username`, headers)
      id = stringValue(data.id)
      name = stringValue(data.name)
      handle = stringValue(data.username)
      break
    }
    case 'pinterest': {
      const data = await fetchAccountJson(`${config.apiUrl}/user_account`, headers)
      id = stringValue(data.id, data.account_id)
      name = stringValue(data.name, data.username)
      handle = stringValue(data.username)
      break
    }
    case 'reddit': {
      const data = await fetchAccountJson(`${config.apiUrl}/api/v1/me`, {
        ...headers,
        'User-Agent': 'bolo-poster:local:1.0',
      })
      id = stringValue(data.id)
      name = stringValue(data.name)
      handle = stringValue(data.name)
      break
    }
    default:
      throw new Error('Unknown platform')
  }

  if (!id) throw new Error('Provider account response did not include an id')
  return { id, name, handle }
}
