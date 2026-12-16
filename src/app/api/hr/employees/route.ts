import { requireHrApi, ensureBalances } from '@/lib/leave/server'
import { assignOnboarding, jsonError } from '@/lib/lms/server'
import { readJsonBody, todayISO } from '@/lib/lms/shared'
import { parseEmployeeFields, normalizeEmail, isEmail } from '@/lib/hr/server'
import { isEmployeeRole } from '@/lib/portal'

export const dynamic = 'force-dynamic'

// HR: add an employee. Creates the sign-in account (Google sign-in works
// immediately for that email; a temporary password is optional), the
// employee record, onboarding trainings and this year's leave credits.
export async function POST(req: Request) {
  const ctx = await requireHrApi()
  if ('error' in ctx) return ctx.error
  const { admin, profile: actor } = ctx
  const body = await readJsonBody(req)
  const email = normalizeEmail(body.email)
  if (!isEmail(email)) return jsonError(400, 'Enter a valid email address')
  const parsed = parseEmployeeFields({ role: 'employee', employment_type: 'full_time', ...body }, actor, { requireName: true })
  if (parsed.error) return parsed.error
  const fields = parsed.fields
  const password = typeof body.password === 'string' ? body.password : ''
  if (password && password.length < 8) return jsonError(400, 'Temporary password must be at least 8 characters')
  if (fields.manager_id) {
    const { data: m } = await admin.from('profiles').select('id').eq('id', fields.manager_id).in('role', ['superadmin', 'pm', 'employee']).maybeSingle()
    if (!m) return jsonError(400, 'Manager not found')
  }

  let userId: string
  const { data: existing } = await admin.from('profiles').select('id, role, company_id, name').eq('email', email).maybeSingle()
  if (existing) {
    if (isEmployeeRole(existing.role)) return jsonError(409, `${existing.name} already has an employee record.`)
    if (existing.company_id || existing.role !== 'client_user') return jsonError(409, 'This email belongs to a client account — use a different email or change it on the Users page.')
    userId = existing.id   // a bare sign-up (e.g. signed in with Google already) → convert
    if (password) await admin.auth.admin.updateUserById(userId, { password })
  } else {
    const { data, error } = await admin.auth.admin.createUser({
      email, email_confirm: true, ...(password ? { password } : {}),
      user_metadata: { name: fields.name }, app_metadata: { role: fields.role },
    })
    if (error || !data.user) return jsonError(400, error?.message ?? 'Could not create the account')
    userId = data.user.id
  }

  const { error: upErr } = await admin.from('profiles').update({
    ...fields, start_date: fields.start_date ?? todayISO(), employee_status: 'active', end_date: null,
  }).eq('id', userId)
  if (upErr) return jsonError(400, upErr.message)

  // Tidy up any invite / access request for this person.
  await admin.from('employee_invites').update({ accepted_at: new Date().toISOString(), accepted_user_id: userId }).eq('email', email).is('accepted_at', null)
  await admin.from('employee_access_requests').update({ status: 'approved', decided_at: new Date().toISOString(), decided_by: actor.id }).eq('user_id', userId).eq('status', 'pending')

  await assignOnboarding(admin, userId, actor.id)
  await ensureBalances(admin, [userId], new Date().getFullYear())
  return Response.json({ id: userId, converted: !!existing })
}
