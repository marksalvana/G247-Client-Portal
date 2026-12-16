import { promoteToEmployee, jsonError } from '@/lib/lms/server'
import { requireHrApi } from '@/lib/leave/server'
import { readJsonBody } from '@/lib/lms/shared'

export const dynamic = 'force-dynamic'

// Approve (→ employee role + onboarding trainings assigned) or decline a request.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireHrApi()   // HR users and super admins
  if ('error' in gate) return gate.error
  const { admin, user } = gate
  const { id } = await params
  const body = await readJsonBody(req)
  const action = body.action
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
  const [job_title, department, start_date] = [str(body.job_title), str(body.department), str(body.start_date)]
  if (action !== 'approve' && action !== 'decline') return jsonError(400, 'Invalid action')

  const { data: request } = await admin.from('employee_access_requests').select('*').eq('id', id).maybeSingle()
  if (!request) return jsonError(404, 'Request not found')
  if (request.status !== 'pending') return jsonError(409, `Request was already ${request.status}`)

  if (action === 'decline') {
    await admin.from('employee_access_requests').update({ status: 'declined', decided_at: new Date().toISOString(), decided_by: user.id }).eq('id', id)
    return Response.json({ ok: true, status: 'declined' })
  }

  const { data: profile } = await admin.from('profiles').select('role, company_id').eq('id', request.user_id).single()
  if (profile?.company_id || (profile && !['client_user', 'employee'].includes(profile.role))) {
    return jsonError(409, 'This account belongs to a client company or already has another role — change it on the Users page instead.')
  }
  await promoteToEmployee(admin, request.user_id, { startDate: start_date || null, jobTitle: job_title, department, decidedBy: user.id })
  return Response.json({ ok: true, status: 'approved' })
}
