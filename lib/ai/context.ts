import { listAiEndpoints, probeMissingImageRoutes } from './endpoints'
import { readLocalSettings } from '../local-settings'
import type { WorkspaceUser } from '../workspace'
import type { ProviderContext } from './providers'

/**
 * The credentials and the local server the studio generates with. The
 * Ollama address comes from the workspace settings, the cloud keys from the
 * environment of the deployment.
 */
export async function getProviderContext(user: WorkspaceUser): Promise<ProviderContext> {
  let ollamaBaseUrl = ''
  try {
    const settings = await readLocalSettings(user)
    ollamaBaseUrl = settings.ai.ollamaBaseUrl
  } catch {
    ollamaBaseUrl = process.env.OLLAMA_BASE_URL?.trim() ?? 'http://127.0.0.1:11434'
  }

  let endpoints: Awaited<ReturnType<typeof listAiEndpoints>> = []
  try {
    endpoints = await listAiEndpoints(user.id)
    // An endpoint that was connected before the app knew about pictures is
    // asked once whether it can draw.
    endpoints = await probeMissingImageRoutes(endpoints)
  } catch {
    endpoints = []
  }

  return {
    ollamaBaseUrl: ollamaBaseUrl || 'http://127.0.0.1:11434',
    openaiApiKey: process.env.OPENAI_API_KEY?.trim() ?? '',
    anthropicApiKey: process.env.ANTHROPIC_API_KEY?.trim() ?? '',
    googleApiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ?? '',
    endpoints: endpoints
      .filter((endpoint) => endpoint.enabled)
      .map((endpoint) => ({
        id: endpoint.id,
        name: endpoint.name,
        baseUrl: endpoint.baseUrl,
        apiKey: endpoint.apiKey,
        models: endpoint.models,
        imageModels: endpoint.imageModels,
        imageRoute: endpoint.imageRoute,
      })),
  }
}
