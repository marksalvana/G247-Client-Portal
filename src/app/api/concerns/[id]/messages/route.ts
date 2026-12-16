import { requireEmployeeApi } from '@/lib/leave/server'
import { jsonError } from '@/lib/lms/server'
import { readJsonBody } from '@/lib/lms/shared'
import { CONCERN_LIMITS as L, isOpenConcern } from '@/lib/concerns/shared'
import { concernForActor, text } from '@/lib/concerns/server'

export const dynamic = 'force-dynamic'

// Add to a concern's timeline. Body: { body, internal? }
//   reporter — adds information while the concern is open (never internal)
//   HR       — messages the reporter, or adds an internal note (internal: true)
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireEmployeeApi()
  if ('error' in ctx) return ctx.error
  const { admin, user, profile } = ctx
  const { id } = await params
  const found = await concernForActor(admin, id, profile)
  if (found.error) return found.error
  const { concern, actor } = found

  const body = await readJsonBody(req)
  const message = text(body.body)
  const internal = body.internal === true
  if (!message) return jsonError(400, 'Write a message first.')
  if (message.length > L.textMax) return jsonError(400, `The message is too long (max ${L.textMax} characters).`)

  if (actor === 'reporter') {
    if (internal) return jsonError(403, 'Only HR can add internal notes.')
    if (!isOpenConcern(concern)) return jsonError(409, `This report is ${concern.status === 'resolved' ? 'resolved' : 'withdrawn'} — submit a new report if you need to raise something else.`)
  }

  if (actor === 'handler' && !internal && !concern.reporter_id) {
    return jsonError(409, 'The reporter’s account was deleted, so they can’t read messages. Add an internal note instead.')
  }

  const { data, error } = await admin.from('employee_concern_updates').insert({
    concern_id: concern.id,
    author_id: user.id,
    author_role: actor === 'reporter' ? 'reporter' : 'hr',
    kind: internal ? 'note' : 'message',
    internal,
    body: message,
  }).select().single()
  if (error) return jsonError(400, error.message)
  return Response.json({ update: data })
}
