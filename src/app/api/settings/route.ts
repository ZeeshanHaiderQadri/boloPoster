import type { NextRequest } from 'next/server'
import { apiErrorResponse, jsonResponse, readJsonBody } from '../../../../lib/api'
import {
  createSettingsResponse,
  patchLocalSettingsSchema,
  readLocalSettings,
  updateLocalSettings,
} from '../../../../lib/local-settings'
import { prisma } from '../../../../lib/prisma'
import { getWorkspaceUser } from '../../../../lib/workspace'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  try {
    const user = await getWorkspaceUser(request)
    const settings = await readLocalSettings(user)
    return jsonResponse(createSettingsResponse(settings, request.url))
  } catch (error) {
    return apiErrorResponse(error)
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await getWorkspaceUser(request)
    const patch = await readJsonBody(request, patchLocalSettingsSchema)
    const settings = await updateLocalSettings(user, patch)

    const profile: { name?: string; email?: string } = {}
    if (patch.displayName !== undefined) profile.name = patch.displayName
    if (patch.email !== undefined) profile.email = patch.email

    if (Object.keys(profile).length > 0) {
      try {
        await prisma.user.update({ where: { id: user.id }, data: profile })
      } catch {
        // JSON settings remain authoritative if the optional profile sync fails.
        console.error('Settings profile sync failed')
      }
    }

    return jsonResponse(createSettingsResponse(settings, request.url))
  } catch (error) {
    return apiErrorResponse(error)
  }
}
