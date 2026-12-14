import { ApiError } from '../api'
import { looksLikeImageModel, looksLikeRouterModel } from './capabilities'
import { buildModelId, PROVIDER_LABELS, type AiModel, type AiProviderId, type AiProviderStatus } from './models'

const REQUEST_TIMEOUT_MS = 120_000

export interface ProviderContext {
  ollamaBaseUrl: string
  openaiApiKey: string
  anthropicApiKey: string
  googleApiKey: string
  /** OpenAI compatible endpoints the workspace connected. */
  endpoints: {
    id: string
    name: string
    baseUrl: string
    apiKey: string | null
    models: string[]
    /** The models of this endpoint that make pictures. */
    imageModels: string[]
    /** Whether the endpoint has a route for pictures. */
    imageRoute: boolean | null
  }[]
}

function hasTextModel(model: string): boolean {
  return !model.includes('embedding') && !model.includes('tts') && !model.includes('whisper')
}

function isImageModel(provider: AiProviderId, model: string): boolean {
  if (provider === 'openai') return model.startsWith('dall-e') || model.startsWith('gpt-image')
  if (provider === 'google') return model.includes('image')
  return false
}

async function fetchJson(url: string, init: RequestInit = {}): Promise<unknown> {
  const response = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: 'no-store',
  })
  const text = await response.text()
  if (!response.ok) {
    throw new ApiError(`The provider returned ${response.status}`, 502)
  }
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    throw new ApiError('The provider returned an unreadable response', 502)
  }
}

/**
 * Lists the models that can actually be used right now. Local models come
 * from the Ollama server, cloud models from the provider itself, so the
 * studio never offers a model the workspace cannot run.
 */
export async function listAiModels(context: ProviderContext): Promise<{
  models: AiModel[]
  providers: AiProviderStatus[]
}> {
  const models: AiModel[] = []
  const providers: AiProviderStatus[] = []

  const ollama = await probeOllama(context.ollamaBaseUrl)
  providers.push(ollama.status)
  if (ollama.status.reachable) {
    for (const model of ollama.models) {
      models.push({
        id: buildModelId('ollama', model),
        provider: 'ollama',
        model,
        label: model,
        type: 'text',
      })
    }
  }

  const openai = await probeOpenAi(context.openaiApiKey)
  providers.push(openai.status)
  for (const model of openai.models) {
    models.push({
      id: buildModelId('openai', model),
      provider: 'openai',
      model,
      label: model,
      type: isImageModel('openai', model) ? 'image' : 'text',
    })
  }

  const anthropic = await probeAnthropic(context.anthropicApiKey)
  providers.push(anthropic.status)
  for (const model of anthropic.models) {
    models.push({
      id: buildModelId('anthropic', model),
      provider: 'anthropic',
      model,
      label: model,
      type: 'text',
    })
  }

  const google = await probeGoogle(context.googleApiKey)
  providers.push(google.status)
  for (const model of google.models) {
    models.push({
      id: buildModelId('google', model),
      provider: 'google',
      model,
      label: model,
      type: isImageModel('google', model) ? 'image' : 'text',
    })
  }

  for (const endpoint of context.endpoints ?? []) {
    for (const model of endpoint.models) {
      // A router serves many models and does not always say which of them
      // draw. What it said comes first, the name has the last word.
      const said = endpoint.imageModels?.includes(model) ?? false
      const byName = looksLikeImageModel(model)
      const draws = said || byName || (endpoint.imageRoute === true && looksLikeRouterModel(model))

      models.push({
        id: buildModelId('custom', `${endpoint.id}:${model}`),
        provider: 'custom',
        model: `${endpoint.id}:${model}`,
        label: `${endpoint.name} · ${model}`,
        type: byName ? 'image' : 'text',
        ...(draws && !byName ? { draws: true } : {}),
      })
    }
    providers.push({
      id: 'custom',
      label: `${endpoint.name} (${endpoint.baseUrl})`,
      configured: true,
      reachable: endpoint.models.length > 0,
      detail: endpoint.models.length
        ? `${endpoint.models.length} models`
        : 'The endpoint reported no models',
    })
  }

  return { models, providers }
}

async function probeOllama(baseUrl: string): Promise<{ status: AiProviderStatus; models: string[] }> {
  const status: AiProviderStatus = {
    id: 'ollama',
    label: PROVIDER_LABELS.ollama,
    configured: true,
    reachable: false,
    detail: 'No local Ollama server answered',
  }

  try {
    const data = await fetchJson(`${baseUrl.replace(/\/$/, '')}/api/tags`)
    const list = Array.isArray((data as { models?: unknown[] })?.models) ? (data as { models: { name?: string }[] }).models : []
    const names = list
      .map((entry) => entry?.name)
      .filter((name): name is string => typeof name === 'string' && name.length > 0)
    if (!names.length) {
      return {
        status: { ...status, reachable: true, detail: 'Ollama is running but has no models pulled' },
        models: [],
      }
    }
    return {
      status: { ...status, reachable: true, detail: `${names.length} local model${names.length === 1 ? '' : 's'}` },
      models: names,
    }
  } catch {
    return { status, models: [] }
  }
}

async function probeOpenAi(apiKey: string): Promise<{ status: AiProviderStatus; models: string[] }> {
  const status: AiProviderStatus = {
    id: 'openai',
    label: PROVIDER_LABELS.openai,
    configured: Boolean(apiKey),
    reachable: false,
    detail: apiKey ? 'OpenAI did not answer' : 'No API key configured',
  }
  if (!apiKey) return { status, models: [] }

  try {
    const data = await fetchJson('https://api.openai.com/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` },
    })
    const list = Array.isArray((data as { data?: unknown[] })?.data) ? (data as { data: { id?: string }[] }).data : []
    const names = list
      .map((entry) => entry?.id)
      .filter((id): id is string => typeof id === 'string' && hasTextModel(id) || (typeof id === 'string' && isImageModel('openai', id)))
    return { status: { ...status, reachable: true, detail: `${names.length} models` }, models: names }
  } catch {
    return { status, models: [] }
  }
}

async function probeAnthropic(apiKey: string): Promise<{ status: AiProviderStatus; models: string[] }> {
  const status: AiProviderStatus = {
    id: 'anthropic',
    label: PROVIDER_LABELS.anthropic,
    configured: Boolean(apiKey),
    reachable: false,
    detail: apiKey ? 'Anthropic did not answer' : 'No API key configured',
  }
  if (!apiKey) return { status, models: [] }

  try {
    const data = await fetchJson('https://api.anthropic.com/v1/models?limit=20', {
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
    })
    const list = Array.isArray((data as { data?: unknown[] })?.data) ? (data as { data: { id?: string }[] }).data : []
    const names = list
      .map((entry) => entry?.id)
      .filter((id): id is string => typeof id === 'string' && hasTextModel(id))
    return { status: { ...status, reachable: true, detail: `${names.length} models` }, models: names }
  } catch {
    return { status, models: [] }
  }
}

async function probeGoogle(apiKey: string): Promise<{ status: AiProviderStatus; models: string[] }> {
  const status: AiProviderStatus = {
    id: 'google',
    label: PROVIDER_LABELS.google,
    configured: Boolean(apiKey),
    reachable: false,
    detail: apiKey ? 'Google AI did not answer' : 'No API key configured',
  }
  if (!apiKey) return { status, models: [] }

  try {
    const data = await fetchJson(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`)
    const list = Array.isArray((data as { models?: unknown[] })?.models) ? (data as { models: { name?: string }[] }).models : []
    const names = list
      .map((entry) => entry?.name)
      .filter((name): name is string => typeof name === 'string' && name.startsWith('models/'))
      .map((name) => name.replace(/^models\//, ''))
      .filter((name) => hasTextModel(name))
    return { status: { ...status, reachable: true, detail: `${names.length} models` }, models: names }
  } catch {
    return { status, models: [] }
  }
}
