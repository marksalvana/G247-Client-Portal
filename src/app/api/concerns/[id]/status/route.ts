import { requireEmployeeApi } from '@/lib/leave/server'
import { jsonError } from '@/lib/lms/server'
import { readJsonBody } from '@/lib/lms/shared'
import { CONCERN_LIMITS as L, isOpenConcern } from '@/lib/concerns/shared'
import { concernForActor, text } from '@/lib/concerns/server'
import type { ConcernStatus } from '@/types'

export const dynamic = 'force-dynamic'

// Change a concern's status. Body: { action, message? }
//   reporter: 'withdraw'                 (open → withdrawn; message = optional reason)
//   HR:       'take'                     (assign to me; new → in review; message = optional note to the reporter)
//             'resolve'                  (open → resolved; message = outcome for the reporter, required)
//             'reopen'                   (resolved → in review; message = optional note to the reporter)
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireEmployeeApi()
  if ('error' in ctx) return ctx.error
  const { admin, user, profile } = ctx
  const { id } = await params
  const found = await concernForActor(admin, id, profile)
  if (found.error) return found.error
  const { concern, actor } = found

  const body = await readJsonBody(req)
  const action = body.action
  const message = text(body.message)
  if (message.length > (action === 'resolve' ? L.resolutionMax : L.textMax)) return jsonError(400, 'The message is too long.')

  const reporterActions = ['withdraw']
  const hrActions = ['take', 'resolve', 'reopen']
  if (![...reporterActions, ...hrActions].includes(action as string)) return jsonError(400, 'Invalid action')
  if (actor === 'reporter' && !reporterActions.includes(action as string)) {
    return jsonError(403, profile.id === concern.reporter_id && hrActions.includes(action as string)
      ? 'You reported this concern, so another HR team member must handle it.'
      : 'Only HR can do that.')
  }
  if (actor === 'handler' && !hrActions.includes(action as string)) return jsonError(403, 'Only the person who reported this concern can withdraw it.')

  const now = new Date().toISOString()
  let patch: Record<string, unknown>
  let next: ConcernStatus = concern.status
  switch (action) {
    case 'withdraw':
      if (!isOpenConcern(concern)) return jsonError(409, `This report is already ${concern.status.replace('_', ' ')}.`)
      next = 'withdrawn'
      patch = { status: next }
      break
    case 'take':
      if (!isOpenConcern(concern)) return jsonError(409, `This concern is ${concern.status} — reopen it first.`)
      if (concern.assigned_to === user.id && concern.status === 'in_review') return jsonError(409, 'You’re already handling this concern.')
      next = 'in_review'
      patch = { status: next, assigned_to: user.id }
      break
    case 'resolve':
      if (!isOpenConcern(concern)) return jsonError(409, `This concern is already ${concern.status.replace('_', ' ')}.`)
      if (!message) return jsonError(400, 'Write the outcome for the person who reported it.')
      next = 'resolved'
      patch = { status: next, resolution: message, resolved_by: user.id, resolved_at: now, assigned_to: concern.assigned_to ?? user.id }
      break
    default: // reopen
      if (concern.status !== 'resolved') return jsonError(409, 'Only resolved concerns can be reopened.')
      next = 'in_review'
      patch = { status: next, resolution: null, resolved_by: null, resolved_at: null, assigned_to: concern.assigned_to ?? user.id }
  }

  // Only apply the change if nobody else changed the status in the meantime.
  const { data: updated } = await admin.from('employee_concerns').update(patch)
    .eq('id', concern.id).eq('status', concern.status).select().maybeSingle()
  if (!updated) return jsonError(409, 'This concern was changed by someone else — refresh and try again.')

  // Every row lists every column: with a multi-row insert PostgREST sets
  // missing keys to NULL rather than the column default.
  const author = { concern_id: concern.id, author_id: user.id, author_role: actor === 'reporter' ? 'reporter' : 'hr' }
  const events: Record<string, unknown>[] = []
  if (next !== concern.status) events.push({ ...author, kind: 'status', internal: false, status: next, body: message || null })
  else if (message) events.push({ ...author, kind: 'message', internal: false, status: null, body: message })
  if (action === 'take') {
    // Audit trail for HR: who picked the case up (internal).
    events.push({ ...author, kind: 'note', internal: true, status: null, body: concern.assigned_to ? `Reassigned to ${profile.name}.` : `Assigned to ${profile.name}.` })
  }
  if (events.length) await admin.from('employee_concern_updates').insert(events)

  return Response.json({ concern: updated })
}
