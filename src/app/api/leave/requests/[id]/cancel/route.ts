import { requireEmployeeApi, isHrProfile } from '@/lib/leave/server'
import { jsonError } from '@/lib/lms/server'
import { todayISO } from '@/lib/lms/shared'

export const dynamic = 'force-dynamic'

// Employees can cancel their own pending leave, or approved leave that
// hasn't started yet. HR can cancel any pending / approved leave.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireEmployeeApi()
  if ('error' in ctx) return ctx.error
  const { admin, user, profile } = ctx
  const { id } = await params
  const { data: request } = await admin.from('leave_requests').select('*').eq('id', id).maybeSingle()
  if (!request) return jsonError(404, 'Leave request not found')

  const hr = isHrProfile(profile)
  if (request.user_id !== user.id && !hr) return jsonError(404, 'Leave request not found')
  if (!['pending', 'approved'].includes(request.status)) return jsonError(409, `This request is already ${request.status}.`)
  if (request.status === 'approved' && !hr && request.start_date <= todayISO()) {
    return jsonError(409, 'This leave has already started — ask HR to change it.')
  }
  const { data } = await admin.from('leave_requests').update({
    status: 'cancelled',
    ...(request.user_id !== user.id ? { reviewed_by: user.id, reviewed_at: new Date().toISOString(), review_note: 'Cancelled by HR' } : {}),
  }).eq('id', id).select().single()
  return Response.json({ request: data })
}
