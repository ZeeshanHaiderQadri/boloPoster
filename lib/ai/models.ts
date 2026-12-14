export type AiProviderId = 'ollama' | 'openai' | 'anthropic' | 'google' | 'custom'

export type AiModelType = 'text' | 'image'

export interface AiModel {
  /** `provider:model`, where the model part may itself contain colons. */
  id: string
  provider: AiProviderId
  /** The name the provider knows the model by. */
  model: string
  label: string
  type: AiModelType
  /**
   * Whether the model can also draw.
   *
   * A model that lets the endpoint pick for itself is a text model and a
   * picture maker at the same time, so this is told apart from the type.
   */
  draws?: boolean
}

export interface AiProviderStatus {
  id: AiProviderId
  label: string
  configured: boolean
  reachable: boolean
  detail: string
}

export function parseModelId(modelId: string): { provider: AiProviderId; model: string } | null {
  const separator = modelId.indexOf(':')
  if (separator <= 0) return null
  const provider = modelId.slice(0, separator)
  const model = modelId.slice(separator + 1)
  if (!['ollama', 'openai', 'anthropic', 'google', 'custom'].includes(provider) || !model) return null
  return { provider: provider as AiProviderId, model }
}

export function buildModelId(provider: AiProviderId, model: string): string {
  return `${provider}:${model}`
}

export const PROVIDER_LABELS: Record<AiProviderId, string> = {
  ollama: 'Ollama (local)',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  google: 'Google AI',
  custom: 'OpenAI compatible',
}
