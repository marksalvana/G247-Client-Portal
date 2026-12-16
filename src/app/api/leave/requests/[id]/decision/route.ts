import { requireHrApi, availableDays } from '@/lib/leave/server'
import { fmtDays } from '@/lib/leave/shared'
import { jsonError } from '@/lib/lms/server'
import { readJsonBody } from '@/lib/lms/shared'

export const dynamic = 'force-dynamic'

// HR approves or rejects a pending request. Body: { action: 'approve'|'reject', note? }
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHrApi()
  if ('error' in ctx) return ctx.error
  const { admin, user } = ctx
  const { id } = await params
  const body = await readJsonBody(req)
  const action = body.action
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 1000) : ''
  if (action !== 'approve' && action !== 'reject') return jsonError(400, 'Invalid action')
  if (action === 'reject' && !note) return jsonError(400, 'Add a note explaining why the request is rejected.')

  const { data: request } = await admin.from('leave_requests').select('*').eq('id', id).maybeSingle()
  if (!request) return jsonError(404, 'Leave request not found')
  if (request.status !== 'pending') return jsonError(409, `This request is already ${request.status}.`)
  if (request.user_id === user.id) return jsonError(403, 'You can’t review your own leave request — another HR approver must do it.')

  if (action === 'approve') {
    const { data: type } = await admin.from('leave_types').select('*').eq('id', request.leave_type_id).single()
    const available = await availableDays(admin, request.user_id, type, Number(request.start_date.slice(0, 4)), request.id)
    if (available != null && Number(request.days) > available) {
      return jsonError(409, `Insufficient balance: the request is ${fmtDays(Number(request.days))} but only ${fmtDays(Math.max(0, available))} ${type.name.toLowerCase()} is available. Adjust the employee’s credits first or reject the request.`)
    }
  }
  const { data } = await admin.from('leave_requests').update({
    status: action === 'approve' ? 'approved' : 'rejected',
    reviewed_by: user.id, reviewed_at: new Date().toISOString(), review_note: note || null,
  }).eq('id', id).eq('status', 'pending').select().single()
  if (!data) return jsonError(409, 'This request was changed by someone else — refresh and try again.')
  return Response.json({ request: data })
}
