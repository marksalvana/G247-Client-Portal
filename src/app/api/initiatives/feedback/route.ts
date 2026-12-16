import { requireEmployeeApi } from '@/lib/leave/server'
import { jsonError } from '@/lib/lms/server'
import { readJsonBody } from '@/lib/lms/shared'
import { initiativeAccess } from '@/lib/initiatives/server'
import { addWeeks, currentWeek, INITIATIVE_LIMITS as L, isWeekStart } from '@/lib/initiatives/shared'

export const dynamic = 'force-dynamic'

// A subscriber's feedback on a colleague's week (shown to the colleague and
// their other subscribers). One per subscriber per week; an empty comment
// removes it. Body: { owner_id, week_start, comment }
export async function PUT(req: Request) {
  const ctx = await requireEmployeeApi()
  if ('error' in ctx) return ctx.error
  const { admin, profile } = ctx
  const body = await readJsonBody(req)
  const access = await initiativeAccess(admin, profile, String(body.owner_id ?? ''))
  if (!access) return jsonError(404, 'Employee not found')
  if (!access.isSubscriber) return jsonError(403, 'Only subscribers can leave feedback on someone’s week.')
  if (!isWeekStart(body.week_start) || body.week_start > addWeeks(currentWeek(), 1)) return jsonError(400, 'Choose a week up to next week.')
  const comment = typeof body.comment === 'string' ? body.comment.trim() : ''
  if (comment.length > L.feedbackMax) return jsonError(400, `The feedback is too long (max ${L.feedbackMax} characters).`)

  const mine = admin.from('initiative_feedback').select('id').eq('owner_id', access.owner.id).eq('week_start', body.week_start).eq('reviewer_id', profile.id)
  const { data: existing } = await mine.maybeSingle()
  if (!comment) {
    if (existing) await admin.from('initiative_feedback').delete().eq('id', existing.id)
    return Response.json({ feedback: null })
  }
  const { data, error } = existing
    ? await admin.from('initiative_feedback').update({ comment, reviewer_name: profile.name }).eq('id', existing.id).select().single()
    : await admin.from('initiative_feedback').insert({ owner_id: access.owner.id, week_start: body.week_start, reviewer_id: profile.id, reviewer_name: profile.name, comment }).select().single()
  if (error) return jsonError(400, error.message)
  return Response.json({ feedback: data })
}
