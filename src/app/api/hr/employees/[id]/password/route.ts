import { requireHrApi } from '@/lib/leave/server'
import { jsonError } from '@/lib/lms/server'
import { readJsonBody } from '@/lib/lms/shared'
import { manageError } from '@/lib/hr/server'

export const dynamic = 'force-dynamic'

// HR: set a temporary password (for people who don't use Google sign-in).
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHrApi()
  if ('error' in ctx) return ctx.error
  const { admin, profile: actor } = ctx
  const { id } = await params
  const { data: target } = await admin.from('profiles').select('id, role').eq('id', id).maybeSingle()
  const denied = manageError(actor, target)
  if (denied) return denied
  const { password } = await readJsonBody(req)
  if (typeof password !== 'string' || password.length < 8) return jsonError(400, 'Password must be at least 8 characters')
  const { error } = await admin.auth.admin.updateUserById(id, { password })
  if (error) return jsonError(400, error.message)
  return Response.json({ ok: true })
}
