import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { generateImage, generateText } from '../lib/ai/generate'
import { buildModelId, parseModelId } from '../lib/ai/models'
import { buildSystemPrompt, buildUserPrompt, parseCharacterLimit } from '../lib/ai/prompts'
import { listAiModels, type ProviderContext } from '../lib/ai/providers'

const context: ProviderContext = {
  ollamaBaseUrl: 'http://127.0.0.1:11434',
  openaiApiKey: '',
  anthropicApiKey: '',
  googleApiKey: '',
  endpoints: [],
}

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
  delete process.env.OPENAI_API_KEY
  delete process.env.ANTHROPIC_API_KEY
})

describe('model ids', () => {
  it('splits the provider from the model, even with colons in the name', () => {
    assert.deepEqual(parseModelId('ollama:lfm3:1.7b-q4_K_M'), { provider: 'ollama', model: 'lfm3:1.7b-q4_K_M' })
    assert.deepEqual(parseModelId('openai:gpt-4o'), { provider: 'openai', model: 'gpt-4o' })
    assert.equal(parseModelId('nonsense'), null)
    assert.equal(parseModelId('unknown:x'), null)
  })

  it('builds an id from a provider and a model', () => {
    assert.equal(buildModelId('google', 'gemini-2.0-flash'), 'google:gemini-2.0-flash')
  })
})

describe('platform prompts', () => {
  it('reads the character limit out of the platform limits', () => {
    assert.equal(parseCharacterLimit('280 characters · 4 images · 2m 20s video'), 280)
    assert.equal(parseCharacterLimit('Unlimited · markdown'), null)
  })

  it('tells the model the limit of the platform', () => {
    const system = buildSystemPrompt({
      id: 'x',
      name: 'X / Twitter',
      limits: '280 characters · 4 images · 2m 20s video',
      description: 'Posts, threads, images, videos, polls, and Spaces.',
    })
    assert.ok(system.includes('280 characters'))
    assert.ok(system.includes('no preamble'))

    const prompt = buildUserPrompt(
      'announce the new engine',
      { id: 'x', name: 'X / Twitter', limits: '280 characters', description: 'Posts.' },
      { tone: 'professional', keywords: ['launch'] },
    )
    assert.ok(prompt.includes('X / Twitter'))
    assert.ok(prompt.includes('professional'))
    assert.ok(prompt.includes('launch'))
    assert.ok(prompt.includes('280 characters'))
  })
})

describe('listing models', () => {
  it('reports the local models and the state of every provider', async () => {
    const mock = mockFetch((url) => {
      if (url.includes('/api/tags')) {
        return { body: { models: [{ name: 'lfm3:1.7b' }, { name: 'qwen3-vl:4b' }] } }
      }
      return { status: 401, body: { error: 'no key' } }
    })
    try {
      const { models, providers } = await listAiModels(context)
      assert.equal(models.length, 2)
      assert.equal(models[0].id, 'ollama:lfm3:1.7b')
      assert.equal(models[0].type, 'text')

      const ollama = providers.find((provider) => provider.id === 'ollama')!
      assert.equal(ollama.reachable, true)
      assert.ok(ollama.detail.includes('2 local models'))

      const openai = providers.find((provider) => provider.id === 'openai')!
      assert.equal(openai.configured, false)
      assert.equal(openai.reachable, false)
      assert.ok(openai.detail.includes('No API key'))
    } finally {
      mock.restore()
    }
  })

  it('does not offer a model the provider cannot run', async () => {
    const mock = mockFetch((url) => {
      if (url.includes('/api/tags')) return { body: { models: [] } }
      return { status: 401, body: {} }
    })
    try {
      const { models, providers } = await listAiModels(context)
      assert.equal(models.length, 0)
      const ollama = providers.find((provider) => provider.id === 'ollama')!
      assert.equal(ollama.reachable, true)
      assert.ok(ollama.detail.includes('no models pulled'))
    } finally {
      mock.restore()
    }
  })
})

describe('generating text', () => {
  it('asks Ollama with the system prompt and reads the answer', async () => {
    const mock = mockFetch(() => ({ body: { message: { content: 'Hello from Ollama' } } }))
    try {
      const text = await generateText({
        modelId: 'ollama:lfm3:1.7b',
        prompt: 'Say hello',
        system: 'You are a writer',
        context,
      })
      assert.equal(text, 'Hello from Ollama')

      const body = JSON.parse(mock.calls[0].init.body as string)
      assert.equal(mock.calls[0].url, 'http://127.0.0.1:11434/api/chat')
      assert.equal(body.messages[0].role, 'system')
      assert.equal(body.messages[0].content, 'You are a writer')
      assert.equal(body.messages[1].content, 'Say hello')
      assert.equal(body.stream, false)
    } finally {
      mock.restore()
    }
  })

  it('asks OpenAI with the key in the header', async () => {
    const mock = mockFetch(() => ({ body: { choices: [{ message: { content: 'Hi from OpenAI' } }] } }))
    try {
      const text = await generateText({
        modelId: 'openai:gpt-4o',
        prompt: 'Say hello',
        context: { ...context, openaiApiKey: 'sk-test' },
      })
      assert.equal(text, 'Hi from OpenAI')
      const headers = mock.calls[0].init.headers as Record<string, string>
      assert.equal(headers.Authorization, 'Bearer sk-test')
      const body = JSON.parse(mock.calls[0].init.body as string)
      assert.equal(body.model, 'gpt-4o')
    } finally {
      mock.restore()
    }
  })

  it('asks Anthropic with its version header', async () => {
    const mock = mockFetch(() => ({ body: { content: [{ type: 'text', text: 'Hi from Claude' }] } }))
    try {
      const text = await generateText({
        modelId: 'anthropic:claude-sonnet-4-5',
        prompt: 'Say hello',
        system: 'You are a writer',
        context: { ...context, anthropicApiKey: 'sk-ant-test' },
      })
      assert.equal(text, 'Hi from Claude')
      const headers = mock.calls[0].init.headers as Record<string, string>
      assert.equal(headers['x-api-key'], 'sk-ant-test')
      assert.equal(headers['anthropic-version'], '2023-06-01')
      const body = JSON.parse(mock.calls[0].init.body as string)
      assert.equal(body.system, 'You are a writer')
      assert.ok(body.max_tokens > 0)
    } finally {
      mock.restore()
    }
  })

  it('asks Google with the key in the query', async () => {
    const mock = mockFetch(() => ({ body: { candidates: [{ content: { parts: [{ text: 'Hi from Gemini' }] } }] } }))
    try {
      const text = await generateText({
        modelId: 'google:gemini-2.0-flash',
        prompt: 'Say hello',
        context: { ...context, googleApiKey: 'goog-test' },
      })
      assert.equal(text, 'Hi from Gemini')
      assert.ok(mock.calls[0].url.includes('gemini-2.0-flash:generateContent'))
      assert.ok(mock.calls[0].url.includes('key=goog-test'))
    } finally {
      mock.restore()
    }
  })

  it('says so when the model answers with nothing', async () => {
    const mock = mockFetch(() => ({ body: { message: { content: '   ' } } }))
    try {
      await assert.rejects(
        () => generateText({ modelId: 'ollama:lfm3', prompt: 'Say hello', context }),
        (error: unknown) => error instanceof Error && error.message.includes('no text'),
      )
    } finally {
      mock.restore()
    }
  })

  it('refuses an empty prompt', async () => {
    await assert.rejects(
      () => generateText({ modelId: 'ollama:lfm3', prompt: '   ', context }),
      (error: unknown) => error instanceof Error && error.message.includes('empty'),
    )
  })
})

describe('generating images', () => {
  it('only supports the providers that can make an image', async () => {
    await assert.rejects(
      () => generateImage({ modelId: 'ollama:lfm3', prompt: 'A cat', context }),
      (error: unknown) => error instanceof Error && error.message.includes('not wired yet'),
    )
  })

  it('returns the url OpenAI gives back', async () => {
    const mock = mockFetch(() => ({ body: { data: [{ url: 'https://cdn.example.com/a.png' }] } }))
    try {
      const image = await generateImage({
        modelId: 'openai:dall-e-3',
        prompt: 'A cat',
        context: { ...context, openaiApiKey: 'sk-test' },
      })
      assert.equal(image.url, 'https://cdn.example.com/a.png')
    } finally {
      mock.restore()
    }
  })
})
