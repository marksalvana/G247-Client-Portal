import { requireHrApi } from '@/lib/leave/server'
import { jsonError } from '@/lib/lms/server'
import { readJsonBody } from '@/lib/lms/shared'
import { isUuid, parseReview, reviewTargetError } from '@/lib/performance/server'

export const dynamic = 'force-dynamic'

// HR starts a performance review (saved as a draft, not visible to the employee).
// Body: { employee_id, review_type, period_start, period_end, review_date, reviewer_id, …optional ratings / text }
export async function POST(req: Request) {
  const ctx = await requireHrApi()
  if ('error' in ctx) return ctx.error
  const { admin, user, profile } = ctx
  const body = await readJsonBody(req)

  if (!isUuid(body.employee_id)) return jsonError(400, 'Choose the employee being reviewed.')
  const { data: employee } = await admin.from('profiles').select('id, role').eq('id', body.employee_id).maybeSingle()
  const denied = reviewTargetError(profile, employee)
  if (denied) return denied

  const parsed = await parseReview(admin, body, { creating: true, employeeId: employee!.id })
  if (parsed.error) return parsed.error

  const { data, error } = await admin.from('performance_reviews').insert({
    ratings: {},
    ...parsed.fields,
    employee_id: employee!.id,
    status: 'draft',
    created_by: user.id,
    updated_by: user.id,
  }).select().single()
  if (error) return jsonError(400, error.message)
  return Response.json({ review: data })
}
