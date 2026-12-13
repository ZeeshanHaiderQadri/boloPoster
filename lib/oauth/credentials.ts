import { ApiError } from '../api'
import { getProvider, PROVIDERS } from './providers'
import { prisma } from '../prisma'

export interface ResolvedCredentials {
  clientId: string
  clientSecret: string
  redirectUri?: string
  /** Where the credential comes from. */
  source: 'workspace' | 'environment'
}

export interface ProviderCredentialState {
  provider: string
  supported: boolean
  configured: boolean
  source: 'workspace' | 'environment' | null
  redirectUri: string | null
}

/**
 * The credentials of a provider app.
 *
 * The workspace owner can set them up once in the app, and after that every
 * user connects with one click while the provider opens its own sign in
 * page. The environment of the deployment is used as a fallback.
 */
export async function resolveProviderCredentials(platform: string): Promise<ResolvedCredentials | null> {
  const definition = getProvider(platform)
  if (!definition) return null

  const stored = await prisma.providerCredential.findUnique({
    where: { provider: definition.id },
    select: { clientId: true, clientSecret: true, redirectUri: true, enabled: true },
  })
  if (stored?.enabled && stored.clientId.trim() && stored.clientSecret.trim()) {
    return {
      clientId: stored.clientId.trim(),
      clientSecret: stored.clientSecret.trim(),
      redirectUri: stored.redirectUri?.trim() || undefined,
      source: 'workspace',
    }
  }

  const clientId = definition.clientIdEnv
    .map((name) => process.env[name]?.trim())
    .find((value) => Boolean(value))
  const clientSecret = process.env[definition.clientSecretEnv]?.trim()

  if (clientId && clientSecret) {
    return {
      clientId,
      clientSecret,
      redirectUri: process.env[definition.redirectUriEnv]?.trim() || undefined,
      source: 'environment',
    }
  }

  return null
}

/** The state of every provider, for the connections and settings pages. */
export async function listProviderCredentialStates(): Promise<ProviderCredentialState[]> {
  const stored = await prisma.providerCredential.findMany({
    select: { provider: true, clientId: true, clientSecret: true, redirectUri: true, enabled: true },
  })
  const byProvider = new Map(stored.map((row) => [row.provider, row]))

  return PROVIDERS.map((definition) => {
    const row = byProvider.get(definition.id)
    if (row?.enabled && row.clientId.trim() && row.clientSecret.trim()) {
      return {
        provider: definition.id,
        supported: true,
        configured: true,
        source: 'workspace' as const,
        redirectUri: row.redirectUri?.trim() || null,
      }
    }

    const clientId = definition.clientIdEnv
      .map((name) => process.env[name]?.trim())
      .find((value) => Boolean(value))
    const clientSecret = process.env[definition.clientSecretEnv]?.trim()
    if (clientId && clientSecret) {
      return {
        provider: definition.id,
        supported: true,
        configured: true,
        source: 'environment' as const,
        redirectUri: process.env[definition.redirectUriEnv]?.trim() || null,
      }
    }

    return {
      provider: definition.id,
      supported: true,
      configured: false,
      source: null,
      redirectUri: null,
    }
  })
}

export async function saveProviderCredential(input: {
  provider: string
  clientId: string
  clientSecret: string
  redirectUri?: string
}): Promise<void> {
  const definition = getProvider(input.provider)
  if (!definition) throw new ApiError('Unknown provider', 400)
  if (!input.clientId.trim() || !input.clientSecret.trim()) {
    throw new ApiError('The client id and the client secret are both needed', 400)
  }

  await prisma.providerCredential.upsert({
    where: { provider: definition.id },
    update: {
      clientId: input.clientId.trim(),
      clientSecret: input.clientSecret.trim(),
      redirectUri: input.redirectUri?.trim() || null,
      enabled: true,
    },
    create: {
      provider: definition.id,
      clientId: input.clientId.trim(),
      clientSecret: input.clientSecret.trim(),
      redirectUri: input.redirectUri?.trim() || null,
      enabled: true,
    },
  })
}

export async function removeProviderCredential(provider: string): Promise<void> {
  const definition = getProvider(provider)
  if (!definition) throw new ApiError('Unknown provider', 400)
  const result = await prisma.providerCredential.deleteMany({ where: { provider: definition.id } })
  if (result.count === 0) throw new ApiError('This provider is not set up in the workspace', 404)
}
