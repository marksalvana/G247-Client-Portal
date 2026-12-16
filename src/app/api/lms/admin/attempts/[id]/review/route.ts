import { requireLmsAdminApi, recomputeAssignment, jsonError } from '@/lib/lms/server'
import { readJsonBody } from '@/lib/lms/shared'
import { finalScore, type EssayGrade } from '@/lib/lms/quiz'

export const dynamic = 'force-dynamic'

// HR reviews an attempt's essay answers.
// Body: { grades: { [questionId]: { accepted: boolean, feedback?: string } }, feedback?: string }
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireLmsAdminApi()
  if ('error' in gate) return gate.error
  const { admin, user } = gate
  const { id } = await params

  const { data: attempt } = await admin.from('quiz_attempts').select('*').eq('id', id).maybeSingle()
  if (!attempt) return jsonError(404, 'Attempt not found')
  if (attempt.status !== 'pending_review') return jsonError(409, 'This attempt has already been reviewed.')
  if (attempt.user_id === user.id) return jsonError(403, 'You can’t review your own quiz — another HR reviewer must do it.')

  const { data: course } = await admin.from('courses').select('pass_score').eq('id', attempt.course_id).single()
  const { data: essays } = await admin.from('quiz_questions').select('id').eq('course_id', attempt.course_id).eq('question_type', 'essay')
  const body = await readJsonBody(req)
  const input = (body.grades && typeof body.grades === 'object' ? body.grades : {}) as Record<string, { accepted?: unknown; feedback?: unknown }>

  const grades: Record<string, EssayGrade> = {}
  for (const q of essays ?? []) {
    // Only grade essays the employee actually answered in this attempt.
    if (!(q.id in (attempt.answers ?? {}))) continue
    const g = input[q.id]
    if (!g || typeof g.accepted !== 'boolean') return jsonError(400, 'Mark every essay answer as accepted or needing revision.')
    const feedback = typeof g.feedback === 'string' ? g.feedback.trim().slice(0, 2000) : ''
    if (!g.accepted && !feedback) return jsonError(400, 'Add feedback for answers that need revision.')
    grades[q.id] = { accepted: g.accepted, feedback: feedback || null }
  }
  const score = finalScore(attempt.mc_correct ?? 0, grades, attempt.question_count ?? 0)
  const passed = score >= (course?.pass_score ?? 100)
  const { data: updated } = await admin.from('quiz_attempts').update({
    status: 'graded', essay_grades: grades, score, passed,
    feedback: typeof body.feedback === 'string' ? body.feedback.trim().slice(0, 2000) || null : null,
    reviewed_by: user.id, reviewed_at: new Date().toISOString(),
  }).eq('id', id).eq('status', 'pending_review').select().single()
  if (!updated) return jsonError(409, 'This attempt was just reviewed by someone else.')
  await recomputeAssignment(admin, attempt.user_id, attempt.course_id)
  return Response.json({ attempt: updated, score, passed })
}
