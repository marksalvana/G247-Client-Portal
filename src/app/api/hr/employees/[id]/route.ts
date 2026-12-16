import { requireHrApi } from '@/lib/leave/server'
import { jsonError } from '@/lib/lms/server'
import { readJsonBody } from '@/lib/lms/shared'
import { manageError, parseEmployeeFields, normalizeEmail, isEmail } from '@/lib/hr/server'

export const dynamic = 'force-dynamic'

// HR: update an employee's record, role / HR access and sign-in email.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHrApi()
  if ('error' in ctx) return ctx.error
  const { admin, profile: actor } = ctx
  const { id } = await params
  const { data: target } = await admin.from('profiles').select('*').eq('id', id).maybeSingle()
  const denied = manageError(actor, target)
  if (denied) return denied

  const body = await readJsonBody(req)
  const parsed = parseEmployeeFields(body, actor)
  if (parsed.error) return parsed.error
  const fields = parsed.fields
  if (id === actor.id && (('role' in fields && fields.role !== target.role) || ('is_hr' in fields && fields.is_hr !== !!target.is_hr))) {
    return jsonError(400, 'You can’t change your own role or HR access — ask another HR user or a super admin.')
  }
  if (fields.manager_id) {
    if (fields.manager_id === id) return jsonError(400, 'An employee can’t be their own manager.')
    const { data: m } = await admin.from('profiles').select('id').eq('id', fields.manager_id).in('role', ['superadmin', 'pm', 'employee']).maybeSingle()
    if (!m) return jsonError(400, 'Manager not found')
  }
  if ((fields.role ?? target.role) === 'superadmin') delete fields.is_hr   // superadmins always have HR access

  if ('email' in body) {
    const email = normalizeEmail(body.email)
    if (email !== target.email) {
      if (!isEmail(email)) return jsonError(400, 'Enter a valid email address')
      const { data: taken } = await admin.from('profiles').select('id').eq('email', email).maybeSingle()
      if (taken) return jsonError(409, 'Another account already uses this email.')
      const { error } = await admin.auth.admin.updateUserById(id, { email, email_confirm: true })
      if (error) return jsonError(400, error.message)
      await admin.from('profiles').update({ email }).eq('id', id)
    }
  }
  if (Object.keys(fields).length) {
    const { error } = await admin.from('profiles').update(fields).eq('id', id)
    if (error) return jsonError(400, error.message)
  }
  const { data } = await admin.from('profiles').select('*').eq('id', id).single()
  return Response.json({ employee: data })
}

// HR: permanently delete an employee and their account. Body: { confirm_email }
// Deleting removes their leave and training history — deactivating keeps it.
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHrApi()
  if ('error' in ctx) return ctx.error
  const { admin, profile: actor } = ctx
  const { id } = await params
  if (id === actor.id) return jsonError(400, 'You can’t delete your own record.')
  const { data: target } = await admin.from('profiles').select('id, role, email').eq('id', id).maybeSingle()
  const denied = manageError(actor, target)
  if (denied) return denied
  const body = await readJsonBody(req)
  if (normalizeEmail(body.confirm_email) !== target!.email.toLowerCase()) {
    return jsonError(400, 'Type the employee’s email address to confirm deletion.')
  }
  const { error } = await admin.auth.admin.deleteUser(id)   // cascades to the profile and related records
  if (error) return jsonError(400, error.message)
  return Response.json({ ok: true })
}
