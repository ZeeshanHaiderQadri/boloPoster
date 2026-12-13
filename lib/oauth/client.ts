import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import type { NextApiRequest } from 'next'
import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { platformSchema, sanitizeReturnTo } from '../validation'

export interface OAuthClientConfig {
  clientId: string
  clientSecret: string
  redirectUri: string
  authorizationUrl: string
  tokenUrl: string
  apiUrl: string
  scopes: string[]
  provider: string
  supportsPkce: boolean
  useBasicAuth: boolean
  scopeSeparator: string
}

export interface OAuthTokens {
  access_token: string
  refresh_token?: string
  expires_at?: number
  token_type: string
  scope: string
}

interface PlatformDefinition {
  clientIdEnv: string[]
  clientSecretEnv: string
  redirectUriEnv: string
  authorizationUrl: string
  tokenUrl: string
  apiUrl: string
  scopes: string[]
  supportsPkce?: boolean
  useBasicAuth?: boolean
  scopeSeparator?: string
}

export interface PlatformConfigurationStatus {
  platform: string
  supported: boolean
  configured: boolean
}

export const OAUTH_STATE_COOKIE = 'bolo_oauth_state'
export const OAUTH_STATE_MAX_AGE_SECONDS = 10 * 60

export interface OAuthStatePayload {
  state: string
  platform: string
  returnTo: string
  expiresAt: number
  codeVerifier?: string
}

/** Public provider metadata only. Credentials are read per request, never exported. */
export const PLATFORM_CONFIGS: Record<string, PlatformDefinition> = {
  x: {
    clientIdEnv: ['X_API_KEY', 'X_CLIENT_ID'],
    clientSecretEnv: 'X_API_SECRET',
    redirectUriEnv: 'X_REDIRECT_URI',
    authorizationUrl: 'https://api.x.com/2/oauth2/authorize',
    tokenUrl: 'https://api.x.com/2/oauth2/token',
    apiUrl: 'https://api.x.com/2',
    scopes: ['tweet.read', 'tweet.write', 'users.read', 'offline.access'],
    supportsPkce: true,
  },
  instagram: {
    clientIdEnv: ['INSTAGRAM_CLIENT_ID'],
    clientSecretEnv: 'INSTAGRAM_CLIENT_SECRET',
    redirectUriEnv: 'INSTAGRAM_REDIRECT_URI',
    authorizationUrl: 'https://api.facebook.com/v18.0/oauth/authorize',
    tokenUrl: 'https://api.facebook.com/v18.0/oauth/access_token',
    apiUrl: 'https://graph.facebook.com/v18.0',
    scopes: ['instagram_basic', 'instagram_content_publish', 'pages_show_list'],
    supportsPkce: true,
  },
  linkedin: {
    clientIdEnv: ['LINKEDIN_CLIENT_ID'],
    clientSecretEnv: 'LINKEDIN_CLIENT_SECRET',
    redirectUriEnv: 'LINKEDIN_REDIRECT_URI',
    authorizationUrl: 'https://www.linkedin.com/oauth/v2/authorization',
    tokenUrl: 'https://www.linkedin.com/oauth/v2/accessToken',
    apiUrl: 'https://api.linkedin.com/v2',
    scopes: ['r_liteprofile', 'r_emailaddress', 'w_member_social'],
    supportsPkce: true,
  },
  threads: {
    clientIdEnv: ['THREADS_CLIENT_ID'],
    clientSecretEnv: 'THREADS_CLIENT_SECRET',
    redirectUriEnv: 'THREADS_REDIRECT_URI',
    authorizationUrl: 'https://api.instagram.com/oauth/authorize',
    tokenUrl: 'https://api.instagram.com/oauth/access_token',
    apiUrl: 'https://graph.threads.googleapis.com/v1.0',
    scopes: ['threads_basic', 'threads_content_publish'],
    supportsPkce: true,
  },
  tiktok: {
    clientIdEnv: ['TIKTOK_CLIENT_KEY', 'TIKTOK_CLIENT_ID'],
    clientSecretEnv: 'TIKTOK_CLIENT_SECRET',
    redirectUriEnv: 'TIKTOK_REDIRECT_URI',
    authorizationUrl: 'https://www.tiktok.com/v2/oauth/authorize',
    tokenUrl: 'https://open.tiktok.com/v2/oauth/token/',
    apiUrl: 'https://open.tiktok.com',
    scopes: ['user.info.basic', 'video.publish', 'video.upload'],
    supportsPkce: true,
    scopeSeparator: ',',
  },
  youtube: {
    clientIdEnv: ['YOUTUBE_CLIENT_ID'],
    clientSecretEnv: 'YOUTUBE_CLIENT_SECRET',
    redirectUriEnv: 'YOUTUBE_REDIRECT_URI',
    authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    apiUrl: 'https://www.googleapis.com/youtube/v3',
    scopes: ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube'],
    supportsPkce: true,
  },
  facebook: {
    clientIdEnv: ['FACEBOOK_CLIENT_ID'],
    clientSecretEnv: 'FACEBOOK_CLIENT_SECRET',
    redirectUriEnv: 'FACEBOOK_REDIRECT_URI',
    authorizationUrl: 'https://www.facebook.com/v18.0/oauth/authorize',
    tokenUrl: 'https://graph.facebook.com/v18.0/oauth/access_token',
    apiUrl: 'https://graph.facebook.com/v18.0',
    scopes: ['pages_manage_posts', 'pages_read_engagement'],
    supportsPkce: true,
  },
  pinterest: {
    clientIdEnv: ['PINTEREST_CLIENT_ID'],
    clientSecretEnv: 'PINTEREST_CLIENT_SECRET',
    redirectUriEnv: 'PINTEREST_REDIRECT_URI',
    authorizationUrl: 'https://www.pinterest.com/oauth/authorize',
    tokenUrl: 'https://api.pinterest.com/v5/oauth/token',
    apiUrl: 'https://api.pinterest.com/v5',
    scopes: ['pins:read', 'pins:write'],
    useBasicAuth: true,
  },
  reddit: {
    clientIdEnv: ['REDDIT_CLIENT_ID'],
    clientSecretEnv: 'REDDIT_CLIENT_SECRET',
    redirectUriEnv: 'REDDIT_REDIRECT_URI',
    authorizationUrl: 'https://www.reddit.com/api/v1/authorize',
    tokenUrl: 'https://www.reddit.com/api/v1/access_token',
    apiUrl: 'https://oauth.reddit.com',
    scopes: ['identity', 'read', 'submit', 'vote'],
    useBasicAuth: true,
  },
}

export const PLATFORM_CATALOG = [
  ...Object.keys(PLATFORM_CONFIGS),
  'medium', 'substack', 'github', 'twitch', 'snapchat', 'weibo', 'bilibili', 'xiaohongshu',
  'mastodon', 'bluesky', 'nostr', 'lens', 'discord', 'telegram', 'whatsapp', 'dribbble',
  'behance', 'spotify', 'kick', 'signal', 'matrix', 'writeas', 'mirror', 'notion', 'flickr',
  'fiftypx', 'unshash', 'shopify', 'etsy', 'vkontakte', 'odnoklassniki', 'xing', 'meetup',
  'eventbrite', 'hashnode', 'devto', 'ghost', 'stackoverflow',
]

function readFirstEnv(names: string[]): string {
  for (const name of names) {
    const value = process.env[name]?.trim()
    if (value) return value
  }
  return ''
}

function parseHttpUrl(value: string): URL {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error('Invalid application URL')
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Invalid application URL')
  }
  return url
}

function getHeader(request: NextApiRequest | NextRequest, name: string): string | null {
  if (request.headers instanceof Headers) return request.headers.get(name)
  const headers = request.headers as Record<string, string | string[] | undefined>
  const value = headers[name]
  return (Array.isArray(value) ? value[0] : value) ?? null
}

export function getAppOrigin(request?: NextApiRequest | NextRequest): string {
  const configured = process.env.APP_URL?.trim()
  if (configured) return parseHttpUrl(configured).origin
  if (!request) return 'http://localhost:3000'

  const forwardedHost = getHeader(request, 'x-forwarded-host')?.split(',')[0].trim()
  const host = forwardedHost || getHeader(request, 'host')
  if (!host || /[/\\?#@\s]/.test(host)) throw new Error('Invalid request origin')

  const forwardedProtocol = getHeader(request, 'x-forwarded-proto')?.split(',')[0].trim()
  let protocol = forwardedProtocol
  if (!protocol || !['http', 'https'].includes(protocol)) {
    protocol = typeof request.url === 'string' ? parseHttpUrl(request.url).protocol.slice(0, -1) : 'http'
  }
  return parseHttpUrl(`${protocol}://${host}`).origin
}

export function getPlatformConfigurationStatus(platform: string): PlatformConfigurationStatus {
  const parsed = platformSchema.safeParse(platform.toLocaleLowerCase())
  if (!parsed.success) return { platform: String(platform).slice(0, 40), supported: false, configured: false }

  const normalized = parsed.data
  const definition = PLATFORM_CONFIGS[normalized]
  if (!definition) return { platform: normalized, supported: false, configured: false }
  const configured = Boolean(
    readFirstEnv(definition.clientIdEnv) && process.env[definition.clientSecretEnv]?.trim()
  )
  return { platform: normalized, supported: true, configured }
}

export function listPlatformConfigurationStatuses(): Record<string, PlatformConfigurationStatus> {
  return Object.fromEntries(PLATFORM_CATALOG.map((platform) => [platform, getPlatformConfigurationStatus(platform)]))
}

export function getOAuthClientConfig(platform: string, origin = getAppOrigin()): OAuthClientConfig {
  const normalized = platformSchema.parse(platform.toLocaleLowerCase())
  const definition = PLATFORM_CONFIGS[normalized]
  if (!definition) throw new Error('Unknown platform')

  const clientId = readFirstEnv(definition.clientIdEnv)
  const clientSecret = process.env[definition.clientSecretEnv]?.trim() ?? ''
  if (!clientId || !clientSecret) throw new Error('Platform is not configured')

  const configuredRedirect = process.env[definition.redirectUriEnv]?.trim()
  const redirectUri = configuredRedirect
    ? parseHttpUrl(configuredRedirect).toString()
    : `${origin}/api/oauth/${normalized}/callback`

  return {
    clientId,
    clientSecret,
    redirectUri,
    authorizationUrl: definition.authorizationUrl,
    tokenUrl: definition.tokenUrl,
    apiUrl: definition.apiUrl,
    scopes: definition.scopes,
    provider: normalized,
    supportsPkce: definition.supportsPkce ?? false,
    useBasicAuth: definition.useBasicAuth ?? false,
    scopeSeparator: definition.scopeSeparator ?? ' ',
  }
}

export function createPkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = randomBytes(32).toString('base64url')
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url')
  return { codeVerifier, codeChallenge }
}

export function generateAuthorizationUrl(
  platform: string,
  options: { origin?: string; state?: string; codeChallenge?: string } = {}
): string {
  const config = getOAuthClientConfig(platform, options.origin)
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: config.scopes.join(config.scopeSeparator),
    state: options.state ?? randomUUID(),
  })

  if (config.supportsPkce && options.codeChallenge) {
    params.set('code_challenge', options.codeChallenge)
    params.set('code_challenge_method', 'S256')
  }
  if (platform === 'reddit') params.set('duration', 'permanent')

  const url = new URL(config.authorizationUrl)
  url.search = params.toString()
  return url.toString()
}

const oauthStateSchema = z
  .object({
    state: z.string().min(16).max(256),
    platform: platformSchema,
    returnTo: z.string().min(1).max(512),
    expiresAt: z.number().int().positive(),
    codeVerifier: z.string().min(43).max(128).optional(),
  })
  .strict()

function stateSignature(payload: string): string {
  const secret = process.env.NEXTAUTH_SECRET?.trim() || 'bolo-local-oauth-state'
  return createHmac('sha256', secret).update(payload).digest('base64url')
}

export function serializeOAuthState(payload: OAuthStatePayload): string {
  const validated = oauthStateSchema.parse({ ...payload, returnTo: sanitizeReturnTo(payload.returnTo) })
  const encoded = Buffer.from(JSON.stringify(validated)).toString('base64url')
  return `${encoded}.${stateSignature(encoded)}`
}

export function parseOAuthState(value: string): OAuthStatePayload | null {
  const [encoded, signature, extra] = value.split('.')
  if (!encoded || !signature || extra) return null
  const expected = Buffer.from(stateSignature(encoded))
  const received = Buffer.from(signature)
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null

  try {
    const parsed = oauthStateSchema.parse(JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')))
    return { ...parsed, returnTo: sanitizeReturnTo(parsed.returnTo) }
  } catch {
    return null
  }
}

export function oauthCookieOptions(origin: string): { httpOnly: true; secure: boolean; sameSite: 'lax'; path: '/'; maxAge: number } {
  return {
    httpOnly: true,
    secure: parseHttpUrl(origin).protocol === 'https:',
    sameSite: 'lax',
    path: '/',
    maxAge: OAUTH_STATE_MAX_AGE_SECONDS,
  }
}
