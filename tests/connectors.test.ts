import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { discoverTelegramChats, getQuickConnector, isQuickConnector, QUICK_CONNECTORS } from '../lib/connectors/quick'
import { PROVIDERS } from '../lib/oauth/providers'
import { getPublishAdapter } from '../lib/publish/adapters'

const TEST_TOKEN = '123456789:AAHabcdefghijklmnopqrstuvwxyz01'

interface Recorded {
  url: string
  init: RequestInit
}

function mockFetch(handler: (url: string, init: RequestInit) => { status?: number; body?: unknown }) {
  const calls: Recorded[] = []
  const original = globalThis.fetch
  globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init: init ?? {} })
    const result = handler(String(input), init ?? {})
    const text = result.body === undefined ? '' : JSON.stringify(result.body)
    return new Response(text, {
      status: result.status ?? 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }) as typeof fetch
  return { calls, restore: () => { globalThis.fetch = original } }
}

afterEach(() => {
  // nothing to clean, the fetch mock is restored per test
})

describe('quick connectors', () => {
  it('covers the platforms that are connected with a credential', () => {
    for (const platform of ['telegram', 'discord', 'bluesky', 'mastodon', 'wordpress', 'devto', 'lemmy', 'hashnode', 'dribbble']) {
      assert.ok(isQuickConnector(platform), `${platform} has no credential connector`)
    }
  })

  it('tells the user what to get and where', () => {
    for (const connector of QUICK_CONNECTORS) {
      assert.ok(connector.requirement.length > 0, `${connector.platform} has no requirement`)
      assert.ok(connector.guide.length > 0, `${connector.platform} has no guide`)
      assert.ok(connector.fields.length > 0, `${connector.platform} has no fields`)
      assert.ok(connector.secretField, `${connector.platform} has no secret field`)
      for (const field of connector.fields) {
        assert.ok(field.key.length > 0)
        assert.ok(field.label.length > 0)
      }
    }
  })

  it('checks the credential with the platform before it is stored', async () => {
    const telegram = getQuickConnector('telegram')!
    const mock = mockFetch((url) => {
      if (url.includes('getMe')) return { body: { ok: true, result: { id: 1, username: 'bolobot' } } }
      if (url.includes('getChatMember')) return { body: { ok: true, result: { status: 'administrator', can_post_messages: true } } }
      if (url.includes('getChat')) return { body: { ok: true, result: { id: -1001, title: 'Bolo news' } } }
      if (url.includes('getUpdates')) return { body: { ok: true, result: [] } }
      return { status: 404, body: {} }
    })
    try {
      const accounts = await telegram.resolve({ token: TEST_TOKEN, chatId: '-1001' })
      const chat = accounts.find((entry) => entry.providerAccountId === '-1001')
      assert.ok(chat, 'the pasted chat is a target')
      assert.equal(chat.name, 'Bolo news')
    } finally {
      mock.restore()
    }
  })

  it('reports a wrong credential instead of storing it', async () => {
    const devto = getQuickConnector('devto')!
    const mock = mockFetch(() => ({ status: 401, body: { error: 'Unauthorized' } }))
    try {
      await assert.rejects(
        () => devto.resolve({ apiKey: 'wrong' }),
        (error: unknown) => error instanceof Error && /Unauthorized/i.test(error.message),
      )
    } finally {
      mock.restore()
    }
  })

  it('posts with the stored credential', async () => {
    const devto = getQuickConnector('devto')!
    const mock = mockFetch((url) => {
      if (url.includes('/users/me')) return { body: { id: 7, username: 'bolo', name: 'Bolo' } }
      if (url.includes('/articles')) return { body: { id: 99, url: 'https://dev.to/bolo/post' } }
      return { status: 404, body: {} }
    })
    try {
      const accounts = await devto.resolve({ apiKey: 'key' })
      assert.equal(accounts[0].handle, '@bolo')

      const published = await devto.publish({ apiKey: 'key' }, 'Hello DEV', [])
      assert.equal(published.externalUrl, 'https://dev.to/bolo/post')
      const body = JSON.parse(mock.calls[1].init.body as string)
      assert.equal(body.body_markdown, 'Hello DEV')
      assert.equal(body.published, true)
    } finally {
      mock.restore()
    }
  })

  it('publishes through the same adapter the studio uses', async () => {
    const telegram = getQuickConnector('telegram')!
    const mock = mockFetch(() => ({ body: { ok: true, result: { message_id: 55 } } }))
    try {
      const result = await getPublishAdapter('telegram')!(
        {
          id: 'a1',
          provider: 'telegram',
          providerAccountId: '-1001',
          accountName: 'Bolo news',
          accountHandle: null,
          accessToken: TEST_TOKEN,
          refreshToken: null,
          expiresAt: null,
          tokenContext: 'key',
          pageId: null,
          config: {},
        },
        { content: 'Hello Telegram', media: [] },
      )
      assert.equal(result.externalId, '55')
      const body = JSON.parse(mock.calls[0].init.body as string)
      assert.equal(body.chat_id, '-1001')
      assert.equal(body.text, 'Hello Telegram')
    } finally {
      mock.restore()
    }
  })
})

describe('provider setup', () => {
  it('tells the owner where to create the app for every provider', () => {
    for (const provider of PROVIDERS) {
      assert.ok(provider.consoleUrl.startsWith('https://'), `${provider.id} has no console url`)
      assert.ok(provider.guide.length > 20, `${provider.id} has no guide`)
    }
  })
})

describe('telegram chat reference', () => {
  it('keeps a numeric id numeric, because telegram does not know "@123"', async () => {
    const telegram = getQuickConnector('telegram')!
    const seen: string[] = []
    const original = globalThis.fetch
    globalThis.fetch = (async (input: string | URL) => {
      const url = String(input)
      seen.push(url)
      if (url.includes('getMe')) {
        return new Response(JSON.stringify({ ok: true, result: { id: 42, username: 'bolobot' } }), { status: 200 })
      }
      if (url.includes('getChatMember')) {
        return new Response(JSON.stringify({ ok: true, result: { status: 'administrator', can_post_messages: true } }), { status: 200 })
      }
      if (url.includes('getUpdates')) {
        return new Response(JSON.stringify({ ok: true, result: [] }), { status: 200 })
      }
      return new Response(JSON.stringify({ ok: true, result: { id: -100777000111, type: 'channel' } }), { status: 200 })
    }) as typeof fetch

    try {
      await telegram.resolve({ token: TEST_TOKEN, chatId: '-100777000111' })
      const chat = seen.find((url) => url.includes('getChat'))
      assert.ok(chat?.includes('chat_id=-100777000111'), chat)
      assert.ok(!chat?.includes('%40'), 'a numeric id must not become a name')
    } finally {
      globalThis.fetch = original
    }
  })

  it('accepts a name, a link or an id', async () => {
    const telegram = getQuickConnector('telegram')!
    const seen: string[] = []
    const original = globalThis.fetch
    globalThis.fetch = (async (input: string | URL) => {
      const url = String(input)
      seen.push(url)
      if (url.includes('getMe')) {
        return new Response(JSON.stringify({ ok: true, result: { id: 42, username: 'bolobot' } }), { status: 200 })
      }
      if (url.includes('getChatMember')) {
        return new Response(JSON.stringify({ ok: true, result: { status: 'administrator', can_post_messages: true } }), { status: 200 })
      }
      return new Response(JSON.stringify({ ok: true, result: { id: -1001, title: 'Bolo news' } }), { status: 200 })
    }) as typeof fetch

    try {
      for (const reference of ['@bolo_news', 'https://t.me/bolo_news', 'bolo_news']) {
        await telegram.resolve({ token: TEST_TOKEN, chatId: reference })
      }
      const chats = seen.filter((url) => url.includes('getChat'))
      assert.ok(chats.length >= 3, 'every reference is looked up')
      for (const url of chats) assert.ok(url.includes('chat_id=%40bolo_news'), url)
    } finally {
      globalThis.fetch = original
    }
  })

  it('refuses the bot itself with the reason', async () => {
    const telegram = getQuickConnector('telegram')!
    const original = globalThis.fetch
    globalThis.fetch = (async (input: string | URL) => {
      const url = String(input)
      if (url.includes('getMe')) {
        return new Response(JSON.stringify({ ok: true, result: { id: 42, username: 'bolobot' } }), { status: 200 })
      }
      if (url.includes('getChatMember')) {
        return new Response(JSON.stringify({ ok: true, result: { status: 'administrator', can_post_messages: true } }), { status: 200 })
      }
      if (url.includes('getUpdates')) {
        return new Response(JSON.stringify({ ok: true, result: [] }), { status: 200 })
      }
      return new Response(JSON.stringify({ ok: true, result: { id: 42, type: 'private' } }), { status: 200 })
    }) as typeof fetch

    try {
      await assert.rejects(
        () => telegram.resolve({ token: TEST_TOKEN, chatId: '42' }),
        (error: unknown) => error instanceof Error && error.message.includes('bot itself'),
      )
    } finally {
      globalThis.fetch = original
    }
  })
})

describe('telegram token', () => {
  it('refuses a token that is not a bot token before it calls the platform', async () => {
    const telegram = getQuickConnector('telegram')!
    const original = globalThis.fetch
    let called = false
    globalThis.fetch = (async () => {
      called = true
      return new Response('{}', { status: 200 })
    }) as typeof fetch

    try {
      await assert.rejects(
        () => telegram.resolve({ token: '9015771369', chatId: '@bolo_news' }),
        (error: unknown) => error instanceof Error && error.message.includes('does not look like a bot token'),
      )
      assert.equal(called, false, 'the platform should not be called with a broken token')
    } finally {
      globalThis.fetch = original
    }
  })

  it('cleans the spaces a copy brings along', async () => {
    const telegram = getQuickConnector('telegram')!
    const seen: string[] = []
    const original = globalThis.fetch
    globalThis.fetch = (async (input: string | URL) => {
      const url = String(input)
      seen.push(url)
      if (url.includes('getMe')) {
        return new Response(JSON.stringify({ ok: true, result: { id: 42, username: 'bolobot' } }), { status: 200 })
      }
      if (url.includes('getChatMember')) {
        return new Response(JSON.stringify({ ok: true, result: { status: 'administrator', can_post_messages: true } }), { status: 200 })
      }
      if (url.includes('getUpdates')) {
        return new Response(JSON.stringify({ ok: true, result: [] }), { status: 200 })
      }
      return new Response(JSON.stringify({ ok: true, result: { id: -1001, title: 'Bolo news', type: 'channel' } }), { status: 200 })
    }) as typeof fetch

    try {
      const accounts = await telegram.resolve({
        token: ' 123456789:AAHabcdefghijklmnopqrstuvwxyz01 ',
        chatId: '@bolo_news',
      })
      assert.ok(accounts.some((entry) => entry.providerAccountId === '-1001'))
      assert.ok(seen[0].includes('bot123456789:AAHabcdefghijklmnopqrstuvwxyz01/getMe'))
    } finally {
      globalThis.fetch = original
    }
  })
})

describe('telegram discovery', () => {
  it('remembers the chats of a token, because telegram hands an update out once', async () => {
    const telegram = getQuickConnector('telegram')!
    const original = globalThis.fetch
    let calls = 0
    globalThis.fetch = (async (input: string | URL) => {
      const url = String(input)
      if (url.includes('getUpdates')) {
        calls += 1
        if (calls > 1) return new Response(JSON.stringify({ ok: true, result: [] }), { status: 200 })
        return new Response(
          JSON.stringify({
            ok: true,
            result: [{ update_id: 1, message: { chat: { id: -1001, title: 'Bolo news', type: 'channel', username: 'bolo_news' } } }],
          }),
          { status: 200 },
        )
      }
      return new Response('{}', { status: 200 })
    }) as typeof fetch

    try {
      const freshToken = '987654321:ZZHdiscoverycache000000000000000'
      const first = await discoverTelegramChats(freshToken)
      assert.equal(first.length, 1)
      assert.equal(first[0].id, '@bolo_news')

      const second = await discoverTelegramChats(freshToken)
      assert.equal(second.length, 1, 'the chats of a token are remembered')
      assert.equal(calls, 1, 'the platform is not asked a second time')
    } finally {
      globalThis.fetch = original
    }
  })
})

describe('one credential, many targets', () => {
  it('turns a bot token into every channel the bot administers', async () => {
    const telegram = getQuickConnector('telegram')!
    const original = globalThis.fetch
    globalThis.fetch = (async (input: string | URL) => {
      const url = String(input)
      if (url.includes('getMe')) {
        return new Response(JSON.stringify({ ok: true, result: { id: 42, username: 'bolobot' } }), { status: 200 })
      }
      if (url.includes('getChatMember')) {
        return new Response(JSON.stringify({ ok: true, result: { status: 'administrator', can_post_messages: true } }), { status: 200 })
      }
      if (url.includes('getUpdates')) {
        return new Response(
          JSON.stringify({
            ok: true,
            result: [
              { update_id: 1, message: { chat: { id: -1001, title: 'News', type: 'channel', username: 'bolo_news' } } },
              { update_id: 2, channel_post: { chat: { id: -1002, title: 'Offers', type: 'channel' } } },
              { update_id: 3, message: { chat: { id: 42, type: 'private' } } },
            ],
          }),
          { status: 200 },
        )
      }
      return new Response('{}', { status: 200 })
    }) as typeof fetch

    try {
      const accounts = await telegram.resolve({ token: '555000111:ZZZmulti00000000000000000000000' })
      const ids = accounts.map((entry) => entry.providerAccountId).sort()
      assert.deepEqual(ids, ['-1002', '@bolo_news'], 'the bot itself is not a target')
    } finally {
      globalThis.fetch = original
    }
  })
})

describe('telegram when the bot knows no chat', () => {
  it('names the bot and says what to do next', async () => {
    const telegram = getQuickConnector('telegram')!
    const original = globalThis.fetch
    globalThis.fetch = (async (input: string | URL) => {
      const url = String(input)
      if (url.includes('getMe')) {
        return new Response(JSON.stringify({ ok: true, result: { id: 9015771369, username: 'BoloBabu_bot' } }), { status: 200 })
      }
      if (url.includes('getChatMember')) {
        return new Response(JSON.stringify({ ok: true, result: { status: 'administrator', can_post_messages: true } }), { status: 200 })
      }
      if (url.includes('getUpdates')) {
        return new Response(JSON.stringify({ ok: true, result: [] }), { status: 200 })
      }
      return new Response('{}', { status: 200 })
    }) as typeof fetch

    try {
      await assert.rejects(
        () => telegram.resolve({ token: '9015771369:AAHemptybot0000000000000000000000' }),
        (error: unknown) =>
          error instanceof Error &&
          error.message.includes('@BoloBabu_bot') &&
          error.message.includes('has not received anything yet'),
      )
    } finally {
      globalThis.fetch = original
    }
  })
})

describe('which chats a token opens', () => {
  const twoChats = {
    ok: true,
    result: [
      { update_id: 1, message: { chat: { id: -1001, title: 'HNT Limited', type: 'channel', username: 'hntlimiteduk' } } },
      { update_id: 2, channel_post: { chat: { id: -1002, title: 'My Channel', type: 'channel', username: 'my_channel' } } },
    ],
  }

  function mockTelegram(chatResponse: unknown) {
    const original = globalThis.fetch
    globalThis.fetch = (async (input: string | URL) => {
      const url = String(input)
      if (url.includes('getMe')) {
        return new Response(JSON.stringify({ ok: true, result: { id: 42, username: 'BoloBabu_bot' } }), { status: 200 })
      }
      if (url.includes('getChatMember')) {
        return new Response(JSON.stringify({ ok: true, result: { status: 'administrator', can_post_messages: true } }), { status: 200 })
      }
      if (url.includes('getUpdates')) {
        return new Response(JSON.stringify(twoChats), { status: 200 })
      }
      if (url.includes('getChat')) {
        return new Response(JSON.stringify(chatResponse), { status: 200 })
      }
      return new Response('{}', { status: 200 })
    }) as typeof fetch
    return () => { globalThis.fetch = original }
  }

  it('connects only the chat that was named, not every chat of the bot', async () => {
    const telegram = getQuickConnector('telegram')!
    const restore = mockTelegram({ ok: true, result: { id: -1002, title: 'My Channel', type: 'channel', username: 'my_channel' } })
    try {
      const accounts = await telegram.resolve({
        token: '111000222:ZZZnamedchat000000000000000000000',
        chatId: '@my_channel',
      })
      assert.equal(accounts.length, 1, 'only the chat that was asked for')
      assert.equal(accounts[0].providerAccountId, '@my_channel')
      assert.equal(accounts[0].name, 'My Channel')
    } finally {
      restore()
    }
  })

  it('connects every chat of the bot when no chat was named', async () => {
    const telegram = getQuickConnector('telegram')!
    const restore = mockTelegram({ ok: false })
    try {
      const accounts = await telegram.resolve({ token: '333000444:ZZZallchats00000000000000000000000' })
      const ids = accounts.map((entry) => entry.providerAccountId).sort()
      assert.deepEqual(ids, ['@hntlimiteduk', '@my_channel'], 'every chat of the bot is a target')
    } finally {
      restore()
    }
  })
})
