import { requireEmployeeApi } from '@/lib/leave/server'
import { jsonError } from '@/lib/lms/server'
import { readJsonBody } from '@/lib/lms/shared'
import { isUuid } from '@/lib/initiatives/server'

export const dynamic = 'force-dynamic'

const MAX_SUBSCRIBERS = 20

// Subscribe a colleague to your initiatives (e.g. the person you report to):
// they'll see your weekly initiatives under Review
// Initiatives and can leave feedback. Body: { subscriber_id }
export async function POST(req: Request) {
  const ctx = await requireEmployeeApi()
  if ('error' in ctx) return ctx.error
  const { admin, user } = ctx
  const body = await readJsonBody(req)
  if (!isUuid(body.subscriber_id)) return jsonError(400, 'Choose a colleague.')
  if (body.subscriber_id === user.id) return jsonError(400, 'You can’t subscribe yourself.')
  const { data: person } = await admin.from('profiles').select('id, name')
    .eq('id', body.subscriber_id).in('role', ['superadmin', 'pm', 'employee']).eq('employee_status', 'active').maybeSingle()
  if (!person) return jsonError(400, 'Choose an active colleague.')
  const { count } = await admin.from('initiative_subscribers').select('owner_id', { count: 'exact', head: true }).eq('owner_id', user.id)
  if ((count ?? 0) >= MAX_SUBSCRIBERS) return jsonError(409, `You can have up to ${MAX_SUBSCRIBERS} subscribers.`)
  const { error } = await admin.from('initiative_subscribers')
    .upsert({ owner_id: user.id, subscriber_id: person.id }, { onConflict: 'owner_id,subscriber_id', ignoreDuplicates: true })
  if (error) return jsonError(400, error.message)
  return Response.json({ subscriber: person })
}

// Remove a subscription.
//   { subscriber_id } — the owner removes one of their subscribers
//   { owner_id }      — a subscriber stops reviewing someone's initiatives
export async function DELETE(req: Request) {
  const ctx = await requireEmployeeApi()
  if ('error' in ctx) return ctx.error
  const { admin, user } = ctx
  const body = await readJsonBody(req)
  const [ownerId, subscriberId] = isUuid(body.subscriber_id) ? [user.id, body.subscriber_id]
    : isUuid(body.owner_id) ? [body.owner_id, user.id] : [null, null]
  if (!ownerId || !subscriberId) return jsonError(400, 'Choose the subscription to remove.')
  const { error } = await admin.from('initiative_subscribers').delete().eq('owner_id', ownerId).eq('subscriber_id', subscriberId)
  if (error) return jsonError(400, error.message)
  return Response.json({ ok: true })
}
