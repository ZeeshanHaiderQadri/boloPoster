import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { generateText } from '../lib/ai/generate'
import { listAiModels, type ProviderContext } from '../lib/ai/providers'
import { localSettingsSchema, patchLocalSettingsSchema } from '../lib/local-settings'

const baseContext: ProviderContext = {
  ollamaBaseUrl: 'http://127.0.0.1:11434',
  openaiApiKey: '',
  anthropicApiKey: '',
  googleApiKey: '',
  endpoints: [],
}

function mockFetch(handler: (url: string, init: RequestInit) => { status?: number; body?: unknown }) {
  const calls: { url: string; init: RequestInit }[] = []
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

describe('OpenAI compatible endpoints', () => {
  const endpoint = {
    id: 'endpoint-1',
    name: 'My gateway',
    baseUrl: 'https://gateway.example.com/v1',
    apiKey: 'sk-test',
    models: ['my-model', 'my-fast-model'],
    imageModels: [] as string[],
    imageRoute: null as boolean | null,
  }

  it('offers the models of the endpoint in the model list', async () => {
    const mock = mockFetch((url) => {
      if (url.includes('/api/tags')) return { body: { models: [] } }
      return { status: 401, body: {} }
    })
    try {
      const { models, providers } = await listAiModels({ ...baseContext, endpoints: [endpoint] })
      const custom = models.filter((model) => model.provider === 'custom')
      assert.equal(custom.length, 2)
      assert.ok(custom[0].id.startsWith('custom:endpoint-1:'))
      assert.ok(custom[0].label.includes('My gateway'))
      assert.ok(providers.some((provider) => provider.label.includes('gateway.example.com')))
    } finally {
      mock.restore()
    }
  })

  it('calls the endpoint like OpenAI', async () => {
    const mock = mockFetch(() => ({ body: { choices: [{ message: { content: 'From the gateway' } }] } }))
    try {
      const text = await generateText({
        modelId: 'custom:endpoint-1:my-model',
        prompt: 'Say hello',
        system: 'You are a writer',
        context: { ...baseContext, endpoints: [endpoint] },
      })
      assert.equal(text, 'From the gateway')
      assert.equal(mock.calls[0].url, 'https://gateway.example.com/v1/chat/completions')
      const headers = mock.calls[0].init.headers as Record<string, string>
      assert.equal(headers.Authorization, 'Bearer sk-test')
      const body = JSON.parse(mock.calls[0].init.body as string)
      assert.equal(body.model, 'my-model')
      assert.equal(body.messages[0].role, 'system')
    } finally {
      mock.restore()
    }
  })

  it('says so when the endpoint is gone', async () => {
    const mock = mockFetch(() => ({ body: {} }))
    try {
      await assert.rejects(
        () => generateText({
          modelId: 'custom:missing:my-model',
          prompt: 'Say hello',
          context: { ...baseContext, endpoints: [endpoint] },
        }),
        (error: unknown) => error instanceof Error && error.message.includes('no longer connected'),
      )
    } finally {
      mock.restore()
    }
  })
})

describe('settings', () => {
  it('accepts every theme of the app', () => {
    for (const theme of ['light', 'dark', 'green', 'yellow', 'blue']) {
      const parsed = localSettingsSchema.safeParse({
        displayName: 'Bolo',
        email: 'bolo@example.com',
        timezone: 'UTC',
        theme,
        density: 'comfortable',
        animation: 'full',
        notifications: { email: true, browser: true, digest: false },
        workspace: { teamCollaboration: true, approvalWorkflow: false, aiContentReview: true },
        ai: { defaultModel: 'ollama:lfm3', ollamaBaseUrl: 'http://127.0.0.1:11434' },
      })
      assert.equal(parsed.success, true, `${theme} was rejected`)
    }
  })

  it('keeps the webhook address and drops the unknown fields', () => {
    const parsed = patchLocalSettingsSchema.safeParse({ webhookUrl: 'https://example.com/hook' })
    assert.equal(parsed.success, true)

    const rejected = patchLocalSettingsSchema.safeParse({ webhookUrl: 'https://example.com/hook', nonsense: true })
    assert.equal(rejected.success, false)
  })

  it('takes any model as the default one', () => {
    const parsed = patchLocalSettingsSchema.safeParse({ ai: { defaultModel: 'custom:abc:my-model' } })
    assert.equal(parsed.success, true)
  })
})
