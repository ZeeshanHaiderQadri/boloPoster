import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { detectImageCapability, looksLikeImageModel, looksLikeRouterModel } from '../lib/ai/capabilities'
import { generateImage, parseCustomModel } from '../lib/ai/generate'
import { listAiModels, type ProviderContext } from '../lib/ai/providers'
import { getQuickConnector, QUICK_CONNECTORS } from '../lib/connectors/quick'
import { sniffImageType } from '../lib/files'
import { getPublishAdapter } from '../lib/publish/adapters'
import { splitIntoLines } from '../lib/studio/compose'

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

describe('knowing which models draw', () => {
  it('knows the families that draw', () => {
    for (const model of ['dall-e-3', 'gpt-image-1', 'imagen-4.0', 'flux-1.1-pro', 'diffusiongemma-26b-a4b-it']) {
      assert.equal(looksLikeImageModel(model), true, model)
    }
  })

  it('knows the families that only read pictures', () => {
    for (const model of ['llava-1.5', 'qwen2.5-vl-72b', 'moondream-3-preview', 'text-embedding-3-large']) {
      assert.equal(looksLikeImageModel(model), false, model)
    }
  })

  it('does not read a picture maker out of an ordinary name', () => {
    // "heimdallr" holds "dall", which is not DALL-E.
    assert.equal(looksLikeImageModel('huggingface-qwen3.8-27b-heimdallr'), false)
  })

  it('knows the models that let the endpoint choose', () => {
    assert.equal(looksLikeRouterModel('auto'), true)
    assert.equal(looksLikeRouterModel('free-router'), true)
    assert.equal(looksLikeRouterModel('gemini-3.8-flash'), false)
  })

  it('believes the endpoint when it says what comes out', () => {
    assert.equal(detectImageCapability({ architecture: { output_modalities: ['text', 'image'] } }), true)
    assert.equal(detectImageCapability({ output_modalities: ['image'] }), true)
    assert.equal(detectImageCapability({ type: 'image' }), true)
    assert.equal(detectImageCapability({ type: 'text' }), false)
    assert.equal(detectImageCapability({ id: 'gemini-3.8-flash' }), undefined)
  })
})

describe('the model list of a router', () => {
  const baseContext: ProviderContext = {
    ollamaBaseUrl: 'http://127.0.0.1:11434',
    openaiApiKey: '',
    anthropicApiKey: '',
    googleApiKey: '',
    endpoints: [],
  }

  const endpoint = {
    id: 'endpoint-1',
    name: 'My gateway',
    baseUrl: 'https://gateway.example.com/v1',
    apiKey: 'sk-test',
    models: ['auto', 'gemini-3.8-flash', 'dall-e-3'],
    imageModels: ['dall-e-3'],
    imageRoute: true,
  }

  it('offers the model that lets the endpoint choose for pictures', async () => {
    const mock = mockFetch((url) => {
      if (url.includes('/api/tags')) return { body: { models: [] } }
      return { status: 401, body: {} }
    })
    try {
      const { models } = await listAiModels({ ...baseContext, endpoints: [endpoint] })
      const auto = models.find((model) => model.id === 'custom:endpoint-1:auto')
      assert.ok(auto, 'auto is missing from the list')
      assert.equal(auto?.type, 'text', 'auto is still a text model')
      assert.equal(auto?.draws, true, 'auto can draw as well')
    } finally {
      mock.restore()
    }
  })

  it('offers the picture makers by their name', async () => {
    const mock = mockFetch((url) => {
      if (url.includes('/api/tags')) return { body: { models: [] } }
      return { status: 401, body: {} }
    })
    try {
      const { models } = await listAiModels({ ...baseContext, endpoints: [endpoint] })
      const dalle = models.find((model) => model.id === 'custom:endpoint-1:dall-e-3')
      assert.equal(dalle?.type, 'image')
      const gemini = models.find((model) => model.id === 'custom:endpoint-1:gemini-3.8-flash')
      assert.equal(gemini?.type, 'text')
    } finally {
      mock.restore()
    }
  })

  it('does not offer a router model for pictures when the endpoint cannot draw', async () => {
    const mock = mockFetch((url) => {
      if (url.includes('/api/tags')) return { body: { models: [] } }
      return { status: 401, body: {} }
    })
    try {
      const { models } = await listAiModels({
        ...baseContext,
        endpoints: [{ ...endpoint, imageRoute: false }],
      })
      const auto = models.find((model) => model.id === 'custom:endpoint-1:auto')
      assert.equal(auto?.draws, undefined)
    } finally {
      mock.restore()
    }
  })
})

describe('drawing through a router', () => {
  const context: ProviderContext = {
    ollamaBaseUrl: 'http://127.0.0.1:11434',
    openaiApiKey: '',
    anthropicApiKey: '',
    googleApiKey: '',
    endpoints: [
      {
        id: 'endpoint-1',
        name: 'My gateway',
        baseUrl: 'https://gateway.example.com/v1',
        apiKey: 'sk-test',
        models: ['auto'],
        imageModels: [],
        imageRoute: true,
      },
    ],
  }

  it('splits the endpoint from the model', () => {
    assert.deepEqual(parseCustomModel('endpoint-1:some/model'), {
      endpointId: 'endpoint-1',
      model: 'some/model',
    })
    assert.equal(parseCustomModel('no-colon'), null)
  })

  it('asks the endpoint for a picture', async () => {
    const mock = mockFetch(() => ({ body: { data: [{ b64_json: 'aGVsbG8=' }] } }))
    try {
      const image = await generateImage({
        modelId: 'custom:endpoint-1:auto',
        prompt: 'a red apple',
        context,
      })
      assert.equal(image.data, 'aGVsbG8=')
      assert.ok(mock.calls[0].url.endsWith('/images/generations'))
      const body = JSON.parse(mock.calls[0].init.body as string)
      assert.equal(body.model, 'auto')
      assert.equal(body.prompt, 'a red apple')
    } finally {
      mock.restore()
    }
  })

  it('asks for a chat when the endpoint has no picture route', async () => {
    const mock = mockFetch((url) => {
      if (url.includes('/images/generations')) {
        return { status: 404, body: { error: { message: 'not found' } } }
      }
      return {
        body: {
          choices: [
            { message: { images: [{ image_url: 'data:image/png;base64,aGVsbG8=' }] } },
          ],
        },
      }
    })
    try {
      const image = await generateImage({
        modelId: 'custom:endpoint-1:auto',
        prompt: 'a red apple',
        context,
      })
      assert.equal(image.data, 'aGVsbG8=')
      assert.equal(image.mimeType, 'image/png')
      assert.ok(mock.calls[1].url.endsWith('/chat/completions'))
    } finally {
      mock.restore()
    }
  })
})

describe('what kind of picture the bytes are', () => {
  it('knows a jpeg from a png', () => {
    assert.equal(sniffImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg')
    assert.equal(sniffImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'image/png')
  })
})

describe('the picture never gets left out quietly', () => {
  it('every connector says what it can take', () => {
    for (const connector of QUICK_CONNECTORS) {
      assert.ok(['none', 'url', 'bytes'].includes(connector.media), `${connector.platform} has no media kind`)
    }
  })

  it('a platform that needs an address refuses a file from the library', async () => {
    const adapter = getPublishAdapter('devto')
    assert.ok(adapter)
    const account = {
      id: 'account-1',
      provider: 'devto',
      providerAccountId: '7',
      accountName: 'Bolo',
      accountHandle: '@bolo',
      accessToken: 'key',
      refreshToken: null,
      expiresAt: null,
      tokenContext: 'key',
      pageId: null,
      config: {},
    }

    await assert.rejects(
      () =>
        adapter!(account, {
          content: 'Hello',
          media: [{ buffer: Buffer.from('x'), mimeType: 'image/png', filename: 'a.png' }],
        }),
      (error: unknown) => error instanceof Error && error.message.includes('public address'),
    )
  })

  it('a platform that takes the file refuses a link', async () => {
    const adapter = getPublishAdapter('telegram')
    assert.ok(adapter)
    const account = {
      id: 'account-1',
      provider: 'telegram',
      providerAccountId: '@channel',
      accountName: 'Channel',
      accountHandle: '@channel',
      accessToken: TEST_TOKEN,
      refreshToken: null,
      expiresAt: null,
      tokenContext: 'key',
      pageId: null,
      config: {},
    }

    await assert.rejects(
      () =>
        adapter!(account, {
          content: 'Hello',
          media: [{ url: 'https://example.com/a.png', mimeType: 'image/png', filename: 'a.png' }],
        }),
      (error: unknown) => error instanceof Error && error.message.includes('needs the file itself'),
    )
  })
})

describe('telegram sends the picture', () => {
  it('sends the file with the text as its caption', async () => {
    const telegram = getQuickConnector('telegram')!
    const mock = mockFetch((url) => {
      if (url.includes('sendPhoto')) {
        return { body: { ok: true, result: { message_id: 77, photo: [{ file_id: 'abc' }] } } }
      }
      return { body: { ok: true, result: { message_id: 78 } } }
    })
    try {
      const published = await telegram.publish(
        { token: TEST_TOKEN, chatId: '@channel' },
        'Hello with a picture',
        [{ buffer: Buffer.from('pretend image'), mimeType: 'image/png', filename: 'a.png' }],
      )
      assert.equal(published.externalId, '77')
      assert.ok(published.externalUrl?.includes('77'))

      const call = mock.calls[0]
      assert.ok(call.url.includes('/sendPhoto'), call.url)
      const form = call.init.body as FormData
      assert.equal(form.get('chat_id'), '@channel')
      assert.equal(form.get('caption'), 'Hello with a picture')
      assert.ok(form.get('photo'), 'the picture was not sent')
    } finally {
      mock.restore()
    }
  })

  it('sends the rest of a long text as a message of its own', async () => {
    const telegram = getQuickConnector('telegram')!
    const mock = mockFetch((url) => {
      if (url.includes('sendPhoto')) return { body: { ok: true, result: { message_id: 79 } } }
      return { body: { ok: true, result: { message_id: 80 } } }
    })
    try {
      const long = 'x'.repeat(1500)
      await telegram.publish(
        { token: TEST_TOKEN, chatId: '@channel' },
        long,
        [{ buffer: Buffer.from('pretend image'), mimeType: 'image/png', filename: 'a.png' }],
      )
      assert.equal(mock.calls.length, 2)
      assert.ok(mock.calls[1].url.includes('/sendMessage'))
      const body = JSON.parse(mock.calls[1].init.body as string)
      assert.equal(body.text.length, 1500 - 1024)
    } finally {
      mock.restore()
    }
  })
})

describe('the words of a post on its picture', () => {
  it('splits the text into lines that fit', () => {
    assert.deepEqual(splitIntoLines('one two three four', 9), ['one two', 'three', 'four'])
  })

  it('keeps the empty lines out', () => {
    assert.deepEqual(splitIntoLines('\n\nhello\n\nworld\n', 40), ['hello', 'world'])
  })

  it('cuts a word that is longer than the line', () => {
    const lines = splitIntoLines('supercalifragilistic', 8)
    assert.ok(lines.length > 1)
    assert.equal(lines.join(''), 'supercalifragilistic')
  })
})
