import { requireHrApi } from '@/lib/leave/server'
import { jsonError } from '@/lib/lms/server'
import { readJsonBody, todayISO } from '@/lib/lms/shared'
import { isISODate } from '@/lib/leave/shared'
import { manageError } from '@/lib/hr/server'

export const dynamic = 'force-dynamic'

// HR: offboard (deactivate) or reactivate an employee.
// Deactivating blocks sign-in, removes portal access, records the end date and
// cancels their pending / future leave — but keeps all history.
// Body: { action: 'deactivate' | 'reactivate', end_date? }
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHrApi()
  if ('error' in ctx) return ctx.error
  const { admin, profile: actor } = ctx
  const { id } = await params
  if (id === actor.id) return jsonError(400, 'You can’t deactivate your own account.')
  const { data: target } = await admin.from('profiles').select('id, role, employee_status').eq('id', id).maybeSingle()
  const denied = manageError(actor, target)
  if (denied) return denied
  const body = await readJsonBody(req)

  if (body.action === 'deactivate') {
    const endDate = isISODate(body.end_date) ? body.end_date : todayISO()
    const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: '876000h' })   // ~100 years
    if (error) return jsonError(400, error.message)
    await admin.from('profiles').update({ employee_status: 'inactive', end_date: endDate }).eq('id', id)
    const note = 'Cancelled — employee offboarded'
    const now = new Date().toISOString()
    await admin.from('leave_requests').update({ status: 'cancelled', reviewed_by: actor.id, reviewed_at: now, review_note: note })
      .eq('user_id', id).eq('status', 'pending')
    await admin.from('leave_requests').update({ status: 'cancelled', reviewed_by: actor.id, reviewed_at: now, review_note: note })
      .eq('user_id', id).eq('status', 'approved').gt('start_date', endDate)
    return Response.json({ ok: true, status: 'inactive' })
  }
  if (body.action === 'reactivate') {
    const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: 'none' })
    if (error) return jsonError(400, error.message)
    await admin.from('profiles').update({ employee_status: 'active', end_date: null }).eq('id', id)
    return Response.json({ ok: true, status: 'active' })
  }
  return jsonError(400, 'Invalid action')
}
