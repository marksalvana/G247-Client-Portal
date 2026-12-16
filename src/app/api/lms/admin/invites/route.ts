import { requireLmsAdminApi, promoteToEmployee, jsonError } from '@/lib/lms/server'
import { isEmployeeRole } from '@/lib/portal'
import { readJsonBody } from '@/lib/lms/shared'

export const dynamic = 'force-dynamic'

// Invite a new employee by (Google) email. When they first sign in to the
// Employee Portal with that address they get access + onboarding assigned.
// If the person already has a bare account (signed up earlier), promote now.
export async function POST(req: Request) {
  const gate = await requireLmsAdminApi()
  if ('error' in gate) return gate.error
  const { admin, user } = gate
  const body = await readJsonBody(req)
  const email = String(body.email ?? '').trim().toLowerCase()
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return jsonError(400, 'Enter a valid email address')
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
  const fields = {
    full_name: str(body.full_name), job_title: str(body.job_title),
    department: str(body.department), start_date: str(body.start_date),
  }
  if (fields.start_date && !/^\d{4}-\d{2}-\d{2}$/.test(fields.start_date)) return jsonError(400, 'Invalid start date')

  const { data: existing } = await admin.from('profiles').select('id, role, company_id, name').eq('email', email).maybeSingle()
  if (existing && isEmployeeRole(existing.role)) return jsonError(409, `${existing.name} already has Employee Portal access.`)
  if (existing && (existing.company_id || existing.role !== 'client_user')) {
    return jsonError(409, 'This email belongs to a client account — change the user\'s role on the Users page instead.')
  }
  const { data: dup } = await admin.from('employee_invites').select('id, accepted_at').eq('email', email).maybeSingle()
  if (dup && !dup.accepted_at) return jsonError(409, 'An invite for this email is already pending.')
  if (dup) await admin.from('employee_invites').delete().eq('id', dup.id)

  const { data: invite, error } = await admin.from('employee_invites')
    .insert({ email, ...fields, invited_by: user.id }).select().single()
  if (error) return jsonError(400, error.message)

  if (existing) {
    await promoteToEmployee(admin, existing.id, { startDate: fields.start_date, jobTitle: fields.job_title, department: fields.department, decidedBy: user.id })
    const { data: accepted } = await admin.from('employee_invites')
      .update({ accepted_at: new Date().toISOString(), accepted_user_id: existing.id }).eq('id', invite.id).select().single()
    return Response.json({ invite: accepted, promoted: true })
  }
  return Response.json({ invite, promoted: false })
}
