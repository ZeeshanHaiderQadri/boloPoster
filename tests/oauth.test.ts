import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  generateAuthorizationUrl,
  getAppOrigin,
  getOAuthClientConfig,
  getPlatformConfigurationStatus,
  parseOAuthState,
  serializeOAuthState,
} from '../lib/oauth/client'
import { OAUTH_PLATFORM_IDS, PROVIDERS } from '../lib/oauth/providers'
import { PLATFORM_CATALOG } from '../src/lib/platform-catalog'

const ORIGINAL_ENV = { ...process.env }

const PLATFORM_ENV: Record<string, string[]> = {
  x: ['X_API_KEY', 'X_API_SECRET'],
  instagram: ['INSTAGRAM_CLIENT_ID', 'INSTAGRAM_CLIENT_SECRET'],
  linkedin: ['LINKEDIN_CLIENT_ID', 'LINKEDIN_CLIENT_SECRET'],
  threads: ['THREADS_CLIENT_ID', 'THREADS_CLIENT_SECRET'],
  tiktok: ['TIKTOK_CLIENT_KEY', 'TIKTOK_CLIENT_SECRET'],
  youtube: ['YOUTUBE_CLIENT_ID', 'YOUTUBE_CLIENT_SECRET'],
  facebook: ['FACEBOOK_CLIENT_ID', 'FACEBOOK_CLIENT_SECRET'],
  pinterest: ['PINTEREST_CLIENT_ID', 'PINTEREST_CLIENT_SECRET'],
  reddit: ['REDDIT_CLIENT_ID', 'REDDIT_CLIENT_SECRET'],
}

beforeEach(() => {
  process.env = { ...ORIGINAL_ENV }
  process.env.NEXTAUTH_SECRET = 'test-secret-value'
  process.env.APP_URL = 'https://bolo.example.com'
  for (const [platform, names] of Object.entries(PLATFORM_ENV)) {
    process.env[names[0]] = `${platform}-client-id`
    process.env[names[1]] = `${platform}-client-secret`
  }
})

afterEach(() => {
  process.env = { ...ORIGINAL_ENV }
})

describe('provider registry', () => {
  it('exposes exactly the platforms the dashboard treats as connectable', () => {
    const catalogIds = PLATFORM_CATALOG.map((platform) => platform.id)
    for (const provider of PROVIDERS) {
      assert.ok(catalogIds.includes(provider.id), `${provider.id} is missing from the platform catalog`)
      assert.ok(OAUTH_PLATFORM_IDS.has(provider.id))
    }
  })

  it('keeps every OAuth platform configured through environment variables', () => {
    for (const provider of PROVIDERS) {
      assert.ok(provider.clientIdEnv.length > 0, `${provider.id} has no client id variable`)
      assert.ok(provider.clientSecretEnv, `${provider.id} has no client secret variable`)
      assert.ok(provider.redirectUriEnv, `${provider.id} has no redirect uri variable`)
    }
  })
})

describe('authorization URL', () => {
  it('uses the X authorization host and space separated scopes', () => {
    const url = new URL(generateAuthorizationUrl('x', { state: 'state-value-that-is-long-enough' }))
    assert.equal(url.origin + url.pathname, 'https://x.com/i/oauth2/authorize')
    assert.equal(url.searchParams.get('scope'), 'tweet.read tweet.write users.read offline.access')
  })

  it('requests offline access from Google so a refresh token is issued', () => {
    const url = new URL(generateAuthorizationUrl('youtube'))
    assert.equal(url.searchParams.get('access_type'), 'offline')
    assert.equal(url.searchParams.get('prompt'), 'consent')
  })

  it('asks Reddit for a permanent grant so a refresh token is issued', () => {
    const url = new URL(generateAuthorizationUrl('reddit'))
    assert.equal(url.searchParams.get('duration'), 'permanent')
  })

  it('joins TikTok scopes with commas', () => {
    const url = new URL(generateAuthorizationUrl('tiktok'))
    assert.equal(url.searchParams.get('scope'), 'user.info.basic,video.publish,video.upload,video.list')
  })

  it('no longer requests the retired LinkedIn scopes', () => {
    const url = new URL(generateAuthorizationUrl('linkedin'))
    const scope = url.searchParams.get('scope') ?? ''
    assert.ok(scope.includes('openid'))
    assert.ok(scope.includes('profile'))
    assert.ok(scope.includes('w_member_social'))
    assert.ok(!scope.includes('r_liteprofile'))
    assert.ok(!scope.includes('r_emailaddress'))
  })

  it('adds the PKCE challenge only for providers that support it', () => {
    const withPkce = new URL(generateAuthorizationUrl('x', { codeChallenge: 'challenge-value' }))
    assert.equal(withPkce.searchParams.get('code_challenge_method'), 'S256')

    const withoutPkce = new URL(generateAuthorizationUrl('reddit', { codeChallenge: 'challenge-value' }))
    assert.equal(withoutPkce.searchParams.get('code_challenge'), null)
  })

  it('always targets the callback route for the platform', () => {
    const config = getOAuthClientConfig('pinterest')
    assert.equal(config.redirectUri, 'https://bolo.example.com/api/oauth/pinterest/callback')
  })
})

describe('token endpoint authentication', () => {
  it('uses HTTP Basic for providers that reject client_secret_post', () => {
    assert.equal(getOAuthClientConfig('x').tokenAuthMethod, 'basic')
    assert.equal(getOAuthClientConfig('reddit').tokenAuthMethod, 'basic')
    assert.equal(getOAuthClientConfig('pinterest').tokenAuthMethod, 'basic')
  })

  it('sends the client credential under the name the provider expects', () => {
    assert.equal(getOAuthClientConfig('tiktok').clientParam, 'client_key')
    assert.equal(getOAuthClientConfig('x').clientParam, 'client_id')
  })
})

describe('configuration status', () => {
  it('reports a platform as configured only when both credentials exist', () => {
    assert.equal(getPlatformConfigurationStatus('x').configured, true)

    delete process.env.X_API_SECRET
    delete process.env.X_CLIENT_ID
    assert.equal(getPlatformConfigurationStatus('x').configured, false)
  })

  it('marks catalog platforms without an adapter as unsupported', () => {
    const status = getPlatformConfigurationStatus('medium')
    assert.equal(status.supported, false)
    assert.equal(status.connectionType, 'catalog')
  })
})

describe('application origin', () => {
  it('prefers APP_URL over request headers', () => {
    assert.equal(getAppOrigin(), 'https://bolo.example.com')
  })

  it('refuses to guess an origin in production', () => {
    delete process.env.APP_URL
    const previous = process.env.NODE_ENV
    process.env = { ...process.env, NODE_ENV: 'production' }
    assert.throws(() => getAppOrigin({ headers: { host: 'bolo.example.com' } } as never))
    process.env = { ...process.env, NODE_ENV: previous }
  })
})

describe('oauth state', () => {
  const payload = {
    state: 'state-value-that-is-long-enough',
    platform: 'x',
    returnTo: '/connections',
    expiresAt: Date.now() + 60_000,
    codeVerifier: 'a'.repeat(64),
  }

  it('round trips a signed state', () => {
    const parsed = parseOAuthState(serializeOAuthState(payload))
    assert.equal(parsed?.platform, 'x')
    assert.equal(parsed?.codeVerifier, payload.codeVerifier)
  })

  it('rejects a tampered payload', () => {
    const signed = serializeOAuthState(payload)
    const [encoded, signature] = signed.split('.')
    const tampered = Buffer.from(JSON.stringify({ ...payload, platform: 'reddit' })).toString('base64url')
    assert.equal(parseOAuthState(`${tampered}.${signature}`), null)
    assert.equal(parseOAuthState(`${encoded}.${signature.slice(0, -1)}x`), null)
  })

  it('fails closed when no signing secret is configured', () => {
    delete process.env.NEXTAUTH_SECRET
    assert.equal(parseOAuthState('anything.anything'), null)
    assert.throws(() => serializeOAuthState(payload))
  })
})
