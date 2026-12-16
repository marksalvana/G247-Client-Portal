import { requireHrApi } from '@/lib/leave/server'
import { jsonError } from '@/lib/lms/server'
import { readJsonBody } from '@/lib/lms/shared'
import { loadReview, parseReview, reviewTargetError } from '@/lib/performance/server'
import type { PerformanceReview } from '@/types'

export const dynamic = 'force-dynamic'

type HrCtx = Exclude<Awaited<ReturnType<typeof requireHrApi>>, { error: Response }>
type Ctx = { error: Response } | (HrCtx & { review: PerformanceReview; error?: undefined })

async function context(id: string): Promise<Ctx> {
  const ctx = await requireHrApi()
  if ('error' in ctx) return { error: ctx.error as Response }   // requireHrApi's error branch
  const review = await loadReview(ctx.admin, id)
  if (!review) return { error: jsonError(404, 'Review not found') }
  const { data: employee } = await ctx.admin.from('profiles').select('id, role').eq('id', review.employee_id).maybeSingle()
  // Same 404 as a missing review when HR isn't allowed to see it (their own).
  if (review.employee_id === ctx.user.id) return { error: jsonError(404, 'Review not found') }
  const denied = reviewTargetError(ctx.profile, employee)
  if (denied) return { error: denied }
  return { ...ctx, review }
}

// HR edits a draft, shares it with the employee, or returns it to draft.
// Body: any review fields, optionally with { action: 'share' } (saves the
// fields, then shares), or { action: 'unshare' }.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await context((await params).id)
  if (c.error) return c.error
  const { admin, user, review } = c
  const body = await readJsonBody(req)
  const action = body.action

  if (action === 'unshare') {
    if (review.status !== 'shared') return jsonError(409, 'This review is already a draft.')
    if (review.acknowledged_at) return jsonError(409, 'The employee has acknowledged this review, so it can no longer be changed.')
    const { data } = await admin.from('performance_reviews')
      .update({ status: 'draft', shared_at: null, shared_by: null, updated_by: user.id })
      .eq('id', review.id).eq('status', 'shared').is('acknowledged_at', null).select().maybeSingle()
    if (!data) return jsonError(409, 'The employee acknowledged this review just now — refresh the page.')
    return Response.json({ review: data })
  }
  if (action !== undefined && action !== 'share') return jsonError(400, 'Invalid action')

  if (review.status !== 'draft') {
    return jsonError(409, review.acknowledged_at
      ? 'The employee has acknowledged this review, so it can no longer be changed.'
      : 'This review has been shared. Return it to draft to make changes.')
  }
  const parsed = await parseReview(admin, body, { creating: false, employeeId: review.employee_id, current: review })
  if (parsed.error) return parsed.error
  const merged = { ...review, ...parsed.fields }

  const update: Record<string, unknown> = { ...parsed.fields, updated_by: user.id }
  if (action === 'share') {
    if (!merged.overall_rating) return jsonError(400, 'Give an overall rating before sharing the review.')
    if (!merged.summary?.trim()) return jsonError(400, 'Write the overall summary before sharing the review.')
    Object.assign(update, { status: 'shared', shared_at: new Date().toISOString(), shared_by: user.id })
  } else if (Object.keys(parsed.fields).length === 0) {
    return jsonError(400, 'Nothing to update.')
  }
  const { data, error } = await admin.from('performance_reviews').update(update)
    .eq('id', review.id).eq('status', 'draft').select().maybeSingle()
  if (error) return jsonError(400, error.message)
  if (!data) return jsonError(409, 'This review was changed by someone else — refresh and try again.')
  return Response.json({ review: data })
}

// HR deletes a draft. Shared reviews are part of the employee's record.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await context((await params).id)
  if (c.error) return c.error
  const { admin, review } = c
  if (review.status !== 'draft') return jsonError(409, 'Only draft reviews can be deleted. Return it to draft first (possible until the employee acknowledges it).')
  await admin.from('performance_reviews').delete().eq('id', review.id).eq('status', 'draft')
  return Response.json({ ok: true })
}
