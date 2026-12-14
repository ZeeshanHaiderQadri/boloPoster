import { ApiError } from '../api'
import { parseModelId, type AiProviderId } from './models'
import type { ProviderContext } from './providers'

const REQUEST_TIMEOUT_MS = 180_000

export interface TextGenerationOptions {
  modelId: string
  prompt: string
  system?: string
  maxTokens?: number
  context: ProviderContext
}

export interface ImageGenerationOptions {
  modelId: string
  prompt: string
  context: ProviderContext
}

export interface GeneratedImage {
  url?: string
  data?: string
  mimeType: string
}

async function postJson(url: string, body: unknown, headers: Record<string, string> = {}): Promise<any> {
  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: 'no-store',
    })
  } catch {
    throw new ApiError('The model did not answer in time', 504)
  }

  const text = await response.text()
  let payload: any = null
  if (text) {
    try {
      payload = JSON.parse(text)
    } catch {
      payload = text
    }
  }

  if (!response.ok) {
    const detail =
      payload?.error?.message ||
      payload?.message ||
      (typeof payload === 'string' ? payload.slice(0, 200) : '')
    throw new ApiError(detail || `The model returned ${response.status}`, 502)
  }
  return payload
}

/** Writes text with a model, whatever the provider is. */
export async function generateText(options: TextGenerationOptions): Promise<string> {
  const parsed = parseModelId(options.modelId)
  if (!parsed) throw new ApiError('Unknown model', 400)

  const prompt = options.prompt.trim()
  if (!prompt) throw new ApiError('The prompt is empty', 400)

  switch (parsed.provider) {
    case 'ollama': {
      const base = options.context.ollamaBaseUrl.replace(/\/$/, '')
      const data = await postJson(`${base}/api/chat`, {
        model: parsed.model,
        messages: [
          ...(options.system ? [{ role: 'system', content: options.system }] : []),
          { role: 'user', content: prompt },
        ],
        stream: false,
        options: { temperature: 0.7 },
      })
      const text = typeof data?.message?.content === 'string' ? data.message.content.trim() : ''
      if (!text) {
        throw new ApiError(
          'The model returned no text. It may have used its whole budget on reasoning, try another model.',
          502,
        )
      }
      return text
    }

    case 'openai': {
      const data = await postJson(
        'https://api.openai.com/v1/chat/completions',
        {
          model: parsed.model,
          messages: [
            ...(options.system ? [{ role: 'system', content: options.system }] : []),
            { role: 'user', content: prompt },
          ],
          ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}),
        },
        { Authorization: `Bearer ${options.context.openaiApiKey}` },
      )
      const text = data?.choices?.[0]?.message?.content
      if (typeof text !== 'string' || !text.trim()) {
        throw new ApiError('The model returned an empty answer', 502)
      }
      return text.trim()
    }

    case 'anthropic': {
      const data = await postJson(
        'https://api.anthropic.com/v1/messages',
        {
          model: parsed.model,
          max_tokens: options.maxTokens ?? 1024,
          ...(options.system ? { system: options.system } : {}),
          messages: [{ role: 'user', content: prompt }],
        },
        {
          'x-api-key': options.context.anthropicApiKey,
          'anthropic-version': '2023-06-01',
        },
      )
      const text = Array.isArray(data?.content)
        ? data.content.filter((part: { type?: string }) => part?.type === 'text').map((part: { text?: string }) => part.text ?? '').join('\n').trim()
        : ''
      if (!text) throw new ApiError('The model returned an empty answer', 502)
      return text
    }

    case 'google': {
      const data = await postJson(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(parsed.model)}:generateContent?key=${options.context.googleApiKey}`,
        {
          ...(options.system ? { systemInstruction: { parts: [{ text: options.system }] } } : {}),
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.7,
            ...(options.maxTokens ? { maxOutputTokens: options.maxTokens } : {}),
          },
        },
      )
      const parts = data?.candidates?.[0]?.content?.parts
      const text = Array.isArray(parts) ? parts.map((part: { text?: string }) => part?.text ?? '').join('').trim() : ''
      if (!text) throw new ApiError('The model returned an empty answer', 502)
      return text
    }

    case 'custom': {
      const separator = parsed.model.indexOf(':')
      const endpointId = separator > 0 ? parsed.model.slice(0, separator) : ''
      const model = separator > 0 ? parsed.model.slice(separator + 1) : parsed.model
      const endpoint = (options.context.endpoints ?? []).find((entry) => entry.id === endpointId)
      if (!endpoint) throw new ApiError('This endpoint is no longer connected', 400)

      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (endpoint.apiKey) headers.Authorization = `Bearer ${endpoint.apiKey}`

      const data = await postJson(
        `${endpoint.baseUrl.replace(/\/$/, '')}/chat/completions`,
        {
          model,
          messages: [
            ...(options.system ? [{ role: 'system', content: options.system }] : []),
            { role: 'user', content: prompt },
          ],
          ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}),
          // Reasoning models should answer instead of writing out their plan.
          chat_template_kwargs: { enable_thinking: false },
        },
        headers,
      )
      const text = data?.choices?.[0]?.message?.content
      if (typeof text !== 'string' || !text.trim()) {
        throw new ApiError('The model returned an empty answer', 502)
      }
      return text.trim()
    }

    default:
      throw new ApiError('Unknown provider', 400)
  }
}

/** Writes an image with a model. Only the providers that can do it are wired. */
/**
 * Splits the model of a custom endpoint into the endpoint and the model.
 *
 * The model part may itself hold colons, so only the first one separates the
 * endpoint from the model.
 */
export function parseCustomModel(model: string): { endpointId: string; model: string } | null {
  const separator = model.indexOf(':')
  if (separator <= 0 || separator >= model.length - 1) return null
  return { endpointId: model.slice(0, separator), model: model.slice(separator + 1) }
}

/** The endpoint a custom model belongs to. */
function findEndpoint(context: ProviderContext, endpointId: string) {
  return (context.endpoints ?? []).find((endpoint) => endpoint.id === endpointId)
}

/**
 * Reads a picture out of an answer, whatever shape the endpoint used.
 */
function readPicture(payload: any): GeneratedImage | null {
  const first = payload?.data?.[0]
  if (first) {
    if (typeof first.b64_json === 'string') {
      return { data: first.b64_json, mimeType: 'image/png' }
    }
    if (typeof first.url === 'string') {
      return { url: first.url, mimeType: 'image/png' }
    }
  }

  // Routers that serve the Gemini picture models answer a chat with the
  // picture inside the message.
  const images = payload?.choices?.[0]?.message?.images
  if (Array.isArray(images) && images.length) {
    const source = images[0]?.image_url
    if (typeof source === 'string' && source.startsWith('data:')) {
      const [header, data] = source.split(',')
      const mimeType = /data:([^;]+)/.exec(header)?.[1] ?? 'image/png'
      return { data, mimeType }
    }
    if (typeof source === 'string') {
      return { url: source, mimeType: 'image/png' }
    }
  }

  return null
}

/**
 * Draws a picture with a model.
 *
 * OpenAI has its own route for pictures. A router is asked for one first and
 * is asked for a chat when it does not know the route, because the Gemini
 * picture models answer a chat with a picture inside it.
 */
export async function generateImage(options: ImageGenerationOptions): Promise<GeneratedImage> {
  const parsed = parseModelId(options.modelId)
  if (!parsed) throw new ApiError('Unknown model', 400)

  const prompt = options.prompt.trim()
  if (!prompt) throw new ApiError('The prompt is empty', 400)

  if (parsed.provider === 'custom') {
    const parts = parseCustomModel(parsed.model)
    if (!parts) throw new ApiError('Unknown model', 400)
    const endpoint = findEndpoint(options.context, parts.endpointId)
    if (!endpoint) throw new ApiError('The endpoint of this model is not connected', 400)

    const base = endpoint.baseUrl.replace(/\/$/, '')
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (endpoint.apiKey) headers.Authorization = `Bearer ${endpoint.apiKey}`

    try {
      const payload = await postJson(
        `${base}/images/generations`,
        { model: parts.model, prompt, n: 1, size: '1024x1024' },
        headers,
      )
      const picture = readPicture(payload)
      if (picture) return picture
    } catch (error) {
      // The endpoint may not know the route. The chat route is tried next.
      if (!(error instanceof ApiError)) throw error
    }

    const payload = await postJson(
      `${base}/chat/completions`,
      {
        model: parts.model,
        messages: [{ role: 'user', content: prompt }],
        modalities: ['image', 'text'],
      },
      headers,
    )
    const picture = readPicture(payload)
    if (!picture) throw new ApiError('The model returned no picture', 502)
    return picture
  }

  if (parsed.provider !== 'openai') {
    throw new ApiError(
      `Image generation with ${parsed.provider} is not wired yet. Use an OpenAI image model or an endpoint that serves one.`,
      400,
    )
  }

  const data = await postJson(
    'https://api.openai.com/v1/images/generations',
    { model: parsed.model, prompt: options.prompt, n: 1, size: '1024x1024' },
    { Authorization: `Bearer ${options.context.openaiApiKey}` },
  )

  const picture = readPicture(data)
  if (!picture) throw new ApiError('The model returned no picture', 502)
  return picture
}

export function providerLabel(provider: AiProviderId): string {
  return provider
}
