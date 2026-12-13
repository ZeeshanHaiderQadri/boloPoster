import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { OAUTH_PLATFORM_IDS } from '../lib/oauth/providers'
import { isQuickConnector, QUICK_CONNECTORS } from '../lib/connectors/quick'
import { getPublishAdapter, PUBLISH_ADAPTERS } from '../lib/publish/adapters'
import { providerFetch } from '../lib/publish/http'
import { guessMimeType, isPublicUrl, requireBinaryMedia, requirePublicMedia } from '../lib/publish/media'
import { isTokenFresh } from '../lib/publish/token'
import { PublishError, type PublishAccount } from '../lib/publish/types'

interface FetchCall {
  url: string
  method: string
  headers: Record<string, string>
  body: unknown
}

interface MockResponse {
  status?: number
  body?: unknown
  headers?: Record<string, string>
}

function mockFetch(responses: MockResponse[] = []) {
  const calls: FetchCall[] = []
  const original = globalThis.fetch
  let index = 0

  globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
    const headers: Record<string, string> = {}
    for (const [key, value] of Object.entries((init?.headers ?? {}) as Record<string, string>)) {
      headers[key.toLowerCase()] = value
    }
    calls.push({
      url: String(input),
      method: init?.method ?? 'GET',
      headers,
      body: init?.body ?? null,
    })
    const next = responses[index] ?? {}
    index += 1
    const text = next.body === undefined ? '' : JSON.stringify(next.body)
    return new Response(text, {
      status: next.status ?? 200,
      headers: { 'Content-Type': 'application/json', ...(next.headers ?? {}) },
    })
  }) as typeof fetch

  return {
    calls,
    restore() {
      globalThis.fetch = original
    },
  }
}

function account(overrides: Partial<PublishAccount> = {}): PublishAccount {
  return {
    id: 'account-1',
    provider: 'x',
    providerAccountId: 'provider-1',
    accountName: 'Bolo',
    accountHandle: '@bolo',
    accessToken: 'token-value',
    refreshToken: null,
    expiresAt: null,
    tokenContext: 'user',
    pageId: null,
    config: {},
    ...overrides,
  }
}

beforeEach(() => {
  process.env.NEXTAUTH_SECRET = 'test-secret-value'
  process.env.APP_URL = 'https://bolo.example.com'
  process.env.INSTAGRAM_CLIENT_ID = 'instagram-client-id'
  process.env.INSTAGRAM_CLIENT_SECRET = 'instagram-client-secret'
})

afterEach(() => {
  delete process.env.INSTAGRAM_CLIENT_ID
  delete process.env.INSTAGRAM_CLIENT_SECRET
})

describe('publish registry', () => {
  it('has an adapter for every platform that can be connected', () => {
    for (const platform of OAUTH_PLATFORM_IDS) {
      assert.ok(getPublishAdapter(platform), `${platform} has no publish adapter`)
    }
  })

  it('does not carry adapters for platforms that cannot be connected', () => {
    for (const platform of Object.keys(PUBLISH_ADAPTERS)) {
      const connectable = OAUTH_PLATFORM_IDS.has(platform) || isQuickConnector(platform)
      assert.ok(connectable, `${platform} is not connectable`)
    }
  })

  it('gives every quick connector a publish adapter', () => {
    for (const connector of QUICK_CONNECTORS) {
      assert.ok(getPublishAdapter(connector.platform), `${connector.platform} has no publish adapter`)
    }
  })
})

describe('provider requests', () => {
  it('publishes a tweet and reports the permalink', async () => {
    const mock = mockFetch([{ body: { data: { id: '1234567890' } } }])
    try {
      const result = await getPublishAdapter('x')!(account(), { content: 'Hello world', media: [] })
      assert.equal(result.externalId, '1234567890')
      assert.equal(result.externalUrl, 'https://x.com/bolo/status/1234567890')

      const call = mock.calls[0]
      assert.equal(call.url, 'https://api.x.com/2/tweets')
      assert.equal(call.method, 'POST')
      assert.equal(call.headers.authorization, 'Bearer token-value')
      assert.deepEqual(JSON.parse(call.body as string), { text: 'Hello world' })
    } finally {
      mock.restore()
    }
  })

  it('refuses media on X because the upload endpoint needs OAuth 1.0a', async () => {
    const mock = mockFetch()
    try {
      await assert.rejects(
        () => getPublishAdapter('x')!(account(), {
          content: 'Hello',
          media: [{ buffer: Buffer.from('x'), mimeType: 'image/png', filename: 'a.png' }],
        }),
        (error: unknown) => error instanceof PublishError && error.code === 'unsupported_media',
      )
      assert.equal(mock.calls.length, 0)
    } finally {
      mock.restore()
    }
  })

  it('publishes a LinkedIn post as the member', async () => {
    const mock = mockFetch([{ status: 201, body: {}, headers: { 'x-restli-id': 'urn:li:share:987' } }])
    try {
      const result = await getPublishAdapter('linkedin')!(
        account({ provider: 'linkedin', providerAccountId: 'member-42' }),
        { content: 'Shipped it', media: [] },
      )
      assert.equal(result.externalId, '987')
      assert.equal(result.externalUrl, 'https://www.linkedin.com/feed/update/urn:li:share:987')

      const body = JSON.parse(mock.calls[0].body as string)
      assert.equal(body.author, 'urn:li:person:member-42')
      assert.equal(body.lifecycleState, 'PUBLISHED')
      assert.equal(body.specificContent['com.linkedin.ugc.ShareContent'].shareCommentary.text, 'Shipped it')
    } finally {
      mock.restore()
    }
  })

  it('creates and then publishes a Threads container', async () => {
    const mock = mockFetch([
      { body: { id: 'container-1' } },
      { body: { id: 'media-1' } },
    ])
    try {
      const result = await getPublishAdapter('threads')!(
        account({ provider: 'threads', providerAccountId: 'threads-user' }),
        { content: 'Thread starter', media: [] },
      )
      assert.equal(result.externalId, 'media-1')
      assert.equal(mock.calls.length, 2)
      assert.equal(mock.calls[0].url, 'https://graph.threads.net/v1.0/threads-user/threads')
      assert.equal(mock.calls[1].url, 'https://graph.threads.net/v1.0/threads-user/threads_publish')
      assert.deepEqual(JSON.parse(mock.calls[1].body as string), { creation_id: 'container-1' })
    } finally {
      mock.restore()
    }
  })

  it('posts Facebook text to the page feed', async () => {
    const mock = mockFetch([{ body: { id: 'page-post-1' } }])
    try {
      await getPublishAdapter('facebook')!(
        account({ provider: 'facebook', providerAccountId: 'page-9', pageId: 'page-9' }),
        { content: 'Hello page', media: [] },
      )
      assert.equal(mock.calls[0].url, 'https://graph.facebook.com/v18.0/page-9/feed')
      assert.deepEqual(JSON.parse(mock.calls[0].body as string), { message: 'Hello page' })
    } finally {
      mock.restore()
    }
  })

  it('posts Facebook media to the photos endpoint', async () => {
    const mock = mockFetch([{ body: { id: 'page-post-2' } }])
    try {
      await getPublishAdapter('facebook')!(
        account({ provider: 'facebook', providerAccountId: 'page-9', pageId: 'page-9' }),
        {
          content: 'Look',
          media: [{ url: 'https://cdn.example.com/a.jpg', mimeType: 'image/jpeg', filename: 'a.jpg' }],
        },
      )
      assert.equal(mock.calls[0].url, 'https://graph.facebook.com/v18.0/page-9/photos')
      const body = JSON.parse(mock.calls[0].body as string)
      assert.equal(body.url, 'https://cdn.example.com/a.jpg')
      assert.equal(body.caption, 'Look')
    } finally {
      mock.restore()
    }
  })

  it('refuses an Instagram post without media', async () => {
    const mock = mockFetch()
    try {
      await assert.rejects(
        () => getPublishAdapter('instagram')!(
          account({ provider: 'instagram', providerAccountId: 'ig-1' }),
          { content: 'Text only', media: [] },
        ),
        (error: unknown) => error instanceof PublishError && error.code === 'invalid_content',
      )
      assert.equal(mock.calls.length, 0)
    } finally {
      mock.restore()
    }
  })

  it('submits a Reddit self post as form data', async () => {
    const mock = mockFetch([{ body: { json: { errors: [], data: { id: 'abc', url: 'https://reddit.com/r/x/abc' } } } }])
    try {
      const result = await getPublishAdapter('reddit')!(account({ provider: 'reddit' }), {
        content: 'Hello Reddit',
        media: [],
      })
      assert.equal(result.externalUrl, 'https://reddit.com/r/x/abc')
      const body = mock.calls[0].body as string
      assert.ok(body.includes('kind=self'))
      assert.ok(body.includes('text=Hello+Reddit'))
      assert.equal(mock.calls[0].headers['user-agent'], 'bolo-poster:local:1.0')
    } finally {
      mock.restore()
    }
  })
})

describe('provider errors', () => {
  it('turns an unauthorized response into a reconnect hint', async () => {
    const mock = mockFetch([{ status: 401, body: { message: 'Invalid token' } }])
    try {
      await assert.rejects(
        () => providerFetch('https://api.x.com/2/tweets', { platform: 'X', token: 'bad' }),
        (error: unknown) =>
          error instanceof PublishError &&
          error.code === 'publish_failed' &&
          error.message.includes('Reconnect the account'),
      )
    } finally {
      mock.restore()
    }
  })

  it('reports rate limiting separately', async () => {
    const mock = mockFetch([{ status: 429, body: {} }])
    try {
      await assert.rejects(
        () => providerFetch('https://api.x.com/2/tweets', { platform: 'X', token: 'x' }),
        (error: unknown) => error instanceof PublishError && error.message.includes('rate limited'),
      )
    } finally {
      mock.restore()
    }
  })
})

describe('media rules', () => {
  it('recognises public urls', () => {
    assert.equal(isPublicUrl('https://cdn.example.com/a.png'), true)
    assert.equal(isPublicUrl('/api/files/abc/content'), false)
  })

  it('guesses the mime type from the extension', () => {
    assert.equal(guessMimeType('https://cdn.example.com/a.mp4'), 'video/mp4')
    assert.equal(guessMimeType('https://cdn.example.com/a.png'), 'image/png')
  })

  it('insists on a public url when the provider fetches the media', () => {
    assert.throws(
      () => requirePublicMedia([{ buffer: Buffer.from('x'), mimeType: 'image/png', filename: 'a.png' }], 'Instagram'),
      (error: unknown) => error instanceof PublishError && error.code === 'unsupported_media',
    )
  })

  it('insists on bytes when the provider uploads the media', () => {
    assert.throws(
      () => requireBinaryMedia([{ url: 'https://cdn.example.com/a.mp4', mimeType: 'video/mp4', filename: 'a.mp4' }], 'YouTube'),
      (error: unknown) => error instanceof PublishError && error.code === 'unsupported_media',
    )
  })
})

describe('token freshness', () => {
  it('treats a token without an expiry as usable', () => {
    assert.equal(isTokenFresh(null), true)
  })

  it('refreshes a token that is about to expire', () => {
    assert.equal(isTokenFresh(new Date(Date.now() + 30_000)), false)
    assert.equal(isTokenFresh(new Date(Date.now() + 10 * 60_000)), true)
    assert.equal(isTokenFresh(new Date(Date.now() - 1000)), false)
  })
})
