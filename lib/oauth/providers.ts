/**
 * Single source of truth for the social platforms that Bolo Poster can
 * authorize against. This module is pure data (no Node built-ins) so the
 * browser bundle and the server both import the same registry.
 *
 * Every value here is verified against the provider's own OAuth
 * documentation — endpoints, client parameter names and token endpoint
 * authentication methods differ per provider and are not interchangeable.
 */

export type OAuthPlatformId =
  | 'x'
  | 'instagram'
  | 'linkedin'
  | 'threads'
  | 'tiktok'
  | 'youtube'
  | 'facebook'
  | 'pinterest'
  | 'reddit'

/** How the provider authenticates the token endpoint request. */
export type TokenAuthMethod = 'basic' | 'body'

/** Which credential the provider expects in the token request body. */
export type ClientParamName = 'client_id' | 'client_key'

/** How the connected account is identified after the token exchange. */
export type AccountStrategy = 'user' | 'page' | 'instagram_business'

export interface ProviderDefinition {
  id: OAuthPlatformId
  name: string
  /** Client id environment variables, tried in order. */
  clientIdEnv: string[]
  clientSecretEnv: string
  redirectUriEnv: string
  authorizationUrl: string
  tokenUrl: string
  /** Base URL for provider API calls after authorization. */
  apiUrl: string
  scopes: string[]
  scopeSeparator: string
  supportsPkce: boolean
  tokenAuthMethod: TokenAuthMethod
  clientParam: ClientParamName
  /** Extra query parameters added to the authorization request. */
  extraAuthorizeParams: Record<string, string>
  accountStrategy: AccountStrategy
  /** Exchange of a short-lived token for a long-lived one. */
  longLived?: { url: string; grantType: string }
  /** Refresh of a long-lived token where the provider issues one. */
  refresh?: { url: string; grantType: string; method: 'get' | 'post' }
  /** Where the owner creates the app for this provider. */
  consoleUrl: string
  /** Short steps for the person who sets the provider up. */
  guide: string
  /** Providers that reject requests without a unique User-Agent. */
  userAgent?: string
}

export const PROVIDERS: ProviderDefinition[] = [
  {
    id: 'x',
    name: 'X / Twitter',
    clientIdEnv: ['X_API_KEY', 'X_CLIENT_ID'],
    clientSecretEnv: 'X_API_SECRET',
    redirectUriEnv: 'X_REDIRECT_URI',
    consoleUrl: 'https://developer.x.com/en/portal/dashboard',
    guide: 'Create an app in the developer portal, open OAuth 2.0, copy the client id and the client secret, and add the redirect URI.',
    authorizationUrl: 'https://x.com/i/oauth2/authorize',
    tokenUrl: 'https://api.x.com/2/oauth2/token',
    apiUrl: 'https://api.x.com/2',
    scopes: ['tweet.read', 'tweet.write', 'users.read', 'offline.access'],
    scopeSeparator: ' ',
    supportsPkce: true,
    // X rejects client_secret_post; confidential clients must use HTTP Basic.
    tokenAuthMethod: 'basic',
    clientParam: 'client_id',
    extraAuthorizeParams: {},
    accountStrategy: 'user',
  },
  {
    id: 'instagram',
    name: 'Instagram',
    clientIdEnv: ['INSTAGRAM_CLIENT_ID'],
    clientSecretEnv: 'INSTAGRAM_CLIENT_SECRET',
    redirectUriEnv: 'INSTAGRAM_REDIRECT_URI',
    consoleUrl: 'https://developers.facebook.com/apps',
    guide: 'Create a Meta app, add the Facebook Login product, copy the client id and the client secret, and add the redirect URI.',
    authorizationUrl: 'https://www.facebook.com/v18.0/dialog/oauth',
    tokenUrl: 'https://graph.facebook.com/v18.0/oauth/access_token',
    apiUrl: 'https://graph.facebook.com/v18.0',
    scopes: ['pages_show_list', 'pages_read_engagement', 'instagram_basic', 'instagram_content_publish', 'instagram_manage_insights'],
    scopeSeparator: ',',
    supportsPkce: true,
    tokenAuthMethod: 'body',
    clientParam: 'client_id',
    extraAuthorizeParams: {},
    accountStrategy: 'instagram_business',
    longLived: { url: 'https://graph.facebook.com/oauth/access_token', grantType: 'fb_exchange_token' },
  },
  {
    id: 'facebook',
    name: 'Facebook',
    clientIdEnv: ['FACEBOOK_CLIENT_ID'],
    clientSecretEnv: 'FACEBOOK_CLIENT_SECRET',
    redirectUriEnv: 'FACEBOOK_REDIRECT_URI',
    consoleUrl: 'https://developers.facebook.com/apps',
    guide: 'Create a Meta app, add the Facebook Login product, copy the client id and the client secret, and add the redirect URI.',
    authorizationUrl: 'https://www.facebook.com/v18.0/dialog/oauth',
    tokenUrl: 'https://graph.facebook.com/v18.0/oauth/access_token',
    apiUrl: 'https://graph.facebook.com/v18.0',
    scopes: ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts'],
    scopeSeparator: ',',
    supportsPkce: true,
    tokenAuthMethod: 'body',
    clientParam: 'client_id',
    extraAuthorizeParams: {},
    accountStrategy: 'page',
    longLived: { url: 'https://graph.facebook.com/oauth/access_token', grantType: 'fb_exchange_token' },
  },
  {
    id: 'threads',
    name: 'Threads',
    clientIdEnv: ['THREADS_CLIENT_ID'],
    clientSecretEnv: 'THREADS_CLIENT_SECRET',
    redirectUriEnv: 'THREADS_REDIRECT_URI',
    consoleUrl: 'https://developers.facebook.com/apps',
    guide: 'Create a Meta app, add the Threads API product, copy the client id and the client secret, and add the redirect URI.',
    authorizationUrl: 'https://www.threads.com/oauth/authorize',
    tokenUrl: 'https://graph.threads.net/oauth/access_token',
    apiUrl: 'https://graph.threads.net/v1.0',
    scopes: ['threads_basic', 'threads_content_publish', 'threads_manage_insights'],
    scopeSeparator: ',',
    supportsPkce: true,
    tokenAuthMethod: 'body',
    clientParam: 'client_id',
    extraAuthorizeParams: {},
    accountStrategy: 'user',
    longLived: { url: 'https://graph.threads.net/access_token', grantType: 'th_exchange_token' },
    // The long-lived Threads token is itself the refresh credential.
    refresh: { url: 'https://graph.threads.net/refresh_access_token', grantType: 'th_refresh_token', method: 'get' },
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    clientIdEnv: ['TIKTOK_CLIENT_KEY', 'TIKTOK_CLIENT_ID'],
    clientSecretEnv: 'TIKTOK_CLIENT_SECRET',
    redirectUriEnv: 'TIKTOK_REDIRECT_URI',
    consoleUrl: 'https://developers.tiktok.com/apps',
    guide: 'Create an app, add the TikTok for Websites product, and copy the client key and the client secret.',
    authorizationUrl: 'https://www.tiktok.com/v2/oauth/authorize',
    tokenUrl: 'https://open.tiktokapis.com/v2/oauth/token/',
    apiUrl: 'https://open.tiktokapis.com',
    scopes: ['user.info.basic', 'video.publish', 'video.upload', 'video.list'],
    scopeSeparator: ',',
    supportsPkce: true,
    tokenAuthMethod: 'body',
    // TikTok names the client credential `client_key`.
    clientParam: 'client_key',
    extraAuthorizeParams: {},
    accountStrategy: 'user',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    clientIdEnv: ['YOUTUBE_CLIENT_ID'],
    clientSecretEnv: 'YOUTUBE_CLIENT_SECRET',
    redirectUriEnv: 'YOUTUBE_REDIRECT_URI',
    consoleUrl: 'https://console.cloud.google.com/apis/credentials',
    guide: 'Create an OAuth client id in the Google console, enable the YouTube Data API v3, then copy the client id and the client secret.',
    authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    apiUrl: 'https://www.googleapis.com/youtube/v3',
    scopes: ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube'],
    scopeSeparator: ' ',
    supportsPkce: true,
    tokenAuthMethod: 'body',
    clientParam: 'client_id',
    // access_type=offline is required for Google to issue a refresh token.
    extraAuthorizeParams: { access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true' },
    accountStrategy: 'user',
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    clientIdEnv: ['LINKEDIN_CLIENT_ID'],
    clientSecretEnv: 'LINKEDIN_CLIENT_SECRET',
    redirectUriEnv: 'LINKEDIN_REDIRECT_URI',
    consoleUrl: 'https://www.linkedin.com/developers/apps',
    guide: 'Create an app, request the Sign In with LinkedIn using OpenID Connect and Share on LinkedIn products, then copy the client id and the client secret.',
    authorizationUrl: 'https://www.linkedin.com/oauth/v2/authorization',
    tokenUrl: 'https://www.linkedin.com/oauth/v2/accessToken',
    apiUrl: 'https://api.linkedin.com/v2',
    // r_liteprofile / r_emailaddress were retired in 2023.
    scopes: ['openid', 'profile', 'email', 'w_member_social'],
    scopeSeparator: ' ',
    supportsPkce: true,
    tokenAuthMethod: 'body',
    clientParam: 'client_id',
    extraAuthorizeParams: {},
    accountStrategy: 'user',
  },
  {
    id: 'pinterest',
    name: 'Pinterest',
    clientIdEnv: ['PINTEREST_CLIENT_ID'],
    clientSecretEnv: 'PINTEREST_CLIENT_SECRET',
    redirectUriEnv: 'PINTEREST_REDIRECT_URI',
    consoleUrl: 'https://developers.pinterest.com/apps/',
    guide: 'Create an app, and copy the client id and the client secret.',
    authorizationUrl: 'https://www.pinterest.com/oauth/authorize',
    tokenUrl: 'https://api.pinterest.com/v5/oauth/token',
    apiUrl: 'https://api.pinterest.com/v5',
    scopes: ['pins:read', 'pins:write'],
    scopeSeparator: ' ',
    supportsPkce: false,
    tokenAuthMethod: 'basic',
    clientParam: 'client_id',
    extraAuthorizeParams: {},
    accountStrategy: 'user',
  },
  {
    id: 'reddit',
    name: 'Reddit',
    clientIdEnv: ['REDDIT_CLIENT_ID'],
    clientSecretEnv: 'REDDIT_CLIENT_SECRET',
    redirectUriEnv: 'REDDIT_REDIRECT_URI',
    consoleUrl: 'https://www.reddit.com/prefs/apps',
    guide: 'Create a script app, set the redirect URI, then copy the client id and the client secret.',
    authorizationUrl: 'https://www.reddit.com/api/v1/authorize',
    tokenUrl: 'https://www.reddit.com/api/v1/access_token',
    apiUrl: 'https://oauth.reddit.com',
    scopes: ['identity', 'read', 'submit', 'vote'],
    scopeSeparator: ' ',
    supportsPkce: false,
    tokenAuthMethod: 'basic',
    clientParam: 'client_id',
    // duration=permanent is what makes Reddit issue a refresh token.
    extraAuthorizeParams: { duration: 'permanent' },
    accountStrategy: 'user',
    userAgent: 'bolo-poster:local:1.0',
  },
]

export const PROVIDER_IDS: OAuthPlatformId[] = PROVIDERS.map((provider) => provider.id)

export const OAUTH_PLATFORM_IDS: ReadonlySet<string> = new Set(PROVIDER_IDS)

const PROVIDER_BY_ID = new Map<string, ProviderDefinition>(PROVIDERS.map((provider) => [provider.id, provider]))

export function getProvider(platform: string): ProviderDefinition | undefined {
  return PROVIDER_BY_ID.get(platform.toLocaleLowerCase())
}

export function providerEnvVars(provider: ProviderDefinition): string[] {
  return [provider.clientIdEnv[0], provider.clientSecretEnv, provider.redirectUriEnv]
}
