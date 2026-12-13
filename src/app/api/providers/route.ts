import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { apiErrorResponse, jsonResponse, readJsonBody } from '@/lib/api'
import {
  listProviderCredentialStates,
  removeProviderCredential,
  saveProviderCredential,
} from '@/lib/oauth/credentials'
import { PROVIDERS } from '@/lib/oauth/providers'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const saveSchema = z
  .object({
    provider: z.string().min(1).max(40),
    clientId: z.string().min(1).max(300),
    clientSecret: z.string().min(1).max(300),
    redirectUri: z.string().trim().max(500).optional(),
  })
  .strict()

const removeSchema = z.object({ provider: z.string().min(1).max(40) }).strict()

/** The providers of the workspace and whether they are set up. */
export async function GET() {
  try {
    const states = await listProviderCredentialStates()
    const stateByProvider = new Map(states.map((state) => [state.provider, state]))

    const providers = PROVIDERS.map((provider) => {
      const state = stateByProvider.get(provider.id)
      return {
        id: provider.id,
        name: provider.name,
        configured: Boolean(state?.configured),
        source: state?.source ?? null,
        redirectUri: state?.redirectUri ?? null,
        consoleUrl: provider.consoleUrl,
        guide: provider.guide,
        scopes: provider.scopes,
        clientIdEnv: provider.clientIdEnv[0],
        clientSecretEnv: provider.clientSecretEnv,
        redirectUriEnv: provider.redirectUriEnv,
      }
    })

    return jsonResponse({ providers })
  } catch (error) {
    return apiErrorResponse(error)
  }
}

/** Sets a provider up so every user of the workspace can connect with one click. */
export async function POST(request: NextRequest) {
  try {
    const input = await readJsonBody(request, saveSchema)
    await saveProviderCredential(input)
    const states = await listProviderCredentialStates()
    return jsonResponse({
      provider: input.provider,
      configured: states.find((state) => state.provider === input.provider)?.configured ?? false,
    })
  } catch (error) {
    return apiErrorResponse(error)
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const input = removeSchema.parse(await request.json())
    await removeProviderCredential(input.provider)
    return jsonResponse({ provider: input.provider, configured: false })
  } catch (error) {
    return apiErrorResponse(error)
  }
}
