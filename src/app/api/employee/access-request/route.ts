import { getSessionProfile, jsonError, resolveEmployeeAccess } from '@/lib/lms/server'

export const dynamic = 'force-dynamic'

// Ask for Employee Portal access (or accept a pending invite for this email).
export async function POST() {
  const { user } = await getSessionProfile()
  if (!user) return jsonError(401, 'Unauthorized')
  const access = await resolveEmployeeAccess(user, { autoRequest: true })
  if (access.state === 'client') return jsonError(409, 'Client accounts cannot request Employee Portal access.')
  return Response.json(access)
}
