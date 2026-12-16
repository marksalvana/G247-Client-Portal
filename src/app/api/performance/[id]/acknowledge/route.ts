import { requireEmployeeApi } from '@/lib/leave/server'
import { jsonError } from '@/lib/lms/server'
import { readJsonBody } from '@/lib/lms/shared'
import { REVIEW_LIMITS as L } from '@/lib/performance/shared'
import { loadReview } from '@/lib/performance/server'

export const dynamic = 'force-dynamic'

// The employee acknowledges a review shared with them. Body: { comment? }
// Acknowledging confirms they've read it (not that they agree); the comment
// is their response, visible to HR.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireEmployeeApi()
  if ('error' in ctx) return ctx.error
  const { admin, user } = ctx
  const review = await loadReview(admin, (await params).id)
  // Drafts and other people's reviews don't exist as far as the employee knows.
  if (!review || review.employee_id !== user.id || review.status !== 'shared') return jsonError(404, 'Review not found')
  if (review.acknowledged_at) return jsonError(409, 'You’ve already acknowledged this review.')

  const body = await readJsonBody(req)
  const comment = typeof body.comment === 'string' ? body.comment.trim() : ''
  if (comment.length > L.commentMax) return jsonError(400, `Your comment is too long (max ${L.commentMax} characters).`)

  const { data } = await admin.from('performance_reviews')
    .update({ acknowledged_at: new Date().toISOString(), employee_comment: comment || null })
    .eq('id', review.id).eq('status', 'shared').is('acknowledged_at', null).select().maybeSingle()
  if (!data) return jsonError(409, 'This review was just changed by HR — refresh the page.')
  return Response.json({ review: data })
}
