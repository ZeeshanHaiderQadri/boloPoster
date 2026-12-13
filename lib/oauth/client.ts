import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import type { NextApiRequest } from 'next'
import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { platformSchema, sanitizeReturnTo } from '../validation'
import {
  getProvider,
  OAUTH_PLATFORM_IDS,
  PROVIDERS,
  type OAuthPlatformId,
  type ProviderDefinition,
  type TokenAuthMethod,
} from './providers'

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
  tokenAuthMethod: TokenAuthMethod
  clientParam: 'client_id' | 'client_key'
  scopeSeparator: string
  extraAuthorizeParams: Record<string, string>
  userAgent?: string
}

export interface OAuthTokens {
  access_token: string
  refresh_token?: string
  expires_at?: number
  token_type: string
  scope: string
}

export interface PlatformConfigurationStatus {
  platform: string
  supported: boolean
  configured: boolean
  /** Set when the platform has a provider-specific credential type (not OAuth). */
  connectionType: 'oauth' | 'catalog'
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
export const PLATFORM_CONFIGS: Record<string, ProviderDefinition> = Object.fromEntries(
  PROVIDERS.map((provider) => [provider.id, provider]),
)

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

/**
 * Resolves the canonical origin used for OAuth redirect URIs.
 *
 * APP_URL is authoritative when set. Forwarded headers are only trusted in
 * development, where a local proxy is the common setup; in production an
 * unset APP_URL is an error rather than a silently spoofable value.
 */
export function getAppOrigin(request?: NextApiRequest | NextRequest): string {
  const configured = process.env.APP_URL?.trim()
  if (configured) return parseHttpUrl(configured).origin
  if (!request) return 'http://localhost:3000'

  if (process.env.NODE_ENV === 'production') {
    throw new Error('APP_URL must be configured in production')
  }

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
  if (!parsed.success) {
    return { platform: String(platform).slice(0, 40), supported: false, configured: false, connectionType: 'catalog' }
  }

  const normalized = parsed.data
  const definition = getProvider(normalized)
  if (!definition) {
    return { platform: normalized, supported: false, configured: false, connectionType: 'catalog' }
  }
  const configured = Boolean(
    readFirstEnv(definition.clientIdEnv) && process.env[definition.clientSecretEnv]?.trim(),
  )
  return { platform: normalized, supported: true, configured, connectionType: 'oauth' }
}

/**
 * Reports configuration status for every platform the user can act on.
 * The catalog is supplied by the caller so the API and the dashboard always
 * agree on the set of platforms.
 */
export function listPlatformConfigurationStatuses(catalog: string[] = [...OAUTH_PLATFORM_IDS]): Record<string, PlatformConfigurationStatus> {
  return Object.fromEntries(catalog.map((platform) => [platform, getPlatformConfigurationStatus(platform)]))
}

export function getOAuthClientConfig(
  platform: string,
  origin = getAppOrigin(),
  credentials?: { clientId: string; clientSecret: string; redirectUri?: string },
): OAuthClientConfig {
  const normalized = platformSchema.parse(platform.toLocaleLowerCase()) as OAuthPlatformId
  const definition = getProvider(normalized)
  if (!definition) throw new Error('Unknown platform')

  const clientId = credentials?.clientId ?? readFirstEnv(definition.clientIdEnv)
  const clientSecret = credentials?.clientSecret ?? process.env[definition.clientSecretEnv]?.trim() ?? ''
  if (!clientId || !clientSecret) throw new Error('Platform is not configured')

  const configuredRedirect = credentials?.redirectUri ?? process.env[definition.redirectUriEnv]?.trim()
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
    supportsPkce: definition.supportsPkce,
    tokenAuthMethod: definition.tokenAuthMethod,
    clientParam: definition.clientParam,
    scopeSeparator: definition.scopeSeparator,
    extraAuthorizeParams: definition.extraAuthorizeParams,
    userAgent: definition.userAgent,
  }
}

export function createPkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = randomBytes(32).toString('base64url')
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url')
  return { codeVerifier, codeChallenge }
}

export function generateAuthorizationUrl(
  platform: string,
  options: { origin?: string; state?: string; codeChallenge?: string } = {},
): string {
  const config = getOAuthClientConfig(platform, options.origin)
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: config.scopes.join(config.scopeSeparator),
    state: options.state ?? randomUUID(),
  })

  for (const [key, value] of Object.entries(config.extraAuthorizeParams)) {
    params.set(key, value)
  }

  if (config.supportsPkce && options.codeChallenge) {
    params.set('code_challenge', options.codeChallenge)
    params.set('code_challenge_method', 'S256')
  }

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

/**
 * Signing key for the OAuth state cookie. The connection flow fails closed
 * when no secret is configured — a shared fallback constant would let anyone
 * forge a state value and defeat the authorization binding.
 */
function stateSignature(payload: string): string {
  const secret = process.env.NEXTAUTH_SECRET?.trim()
  if (!secret) throw new Error('NEXTAUTH_SECRET must be configured for OAuth connections')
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

  let expected: string
  try {
    expected = stateSignature(encoded)
  } catch {
    return null
  }

  const expectedBuffer = Buffer.from(expected)
  const receivedBuffer = Buffer.from(signature)
  if (expectedBuffer.length !== receivedBuffer.length || !timingSafeEqual(expectedBuffer, receivedBuffer)) return null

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
