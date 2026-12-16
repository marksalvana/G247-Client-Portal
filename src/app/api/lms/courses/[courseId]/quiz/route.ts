import { employeeCourseContext, allLessonsDone } from '@/lib/lms/employee-guard'
import { jsonError, recomputeAssignment } from '@/lib/lms/server'
import { readJsonBody } from '@/lib/lms/shared'
import { wordCount } from '@/lib/lms/quiz'

export const dynamic = 'force-dynamic'

// Submit a quiz attempt. Body: { answers: { [questionId]: optionIndex | essayText } }
//  • Multiple-choice questions are graded here (the key never leaves the server).
//  • If the quiz has essay questions the attempt is 'pending_review' until HR
//    reviews it in Quiz Reviews; otherwise it's graded immediately.
export async function POST(req: Request, { params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params
  const ctx = await employeeCourseContext(courseId)
  if ('error' in ctx) return ctx.error
  const { admin, user, course } = ctx

  if (!(await allLessonsDone(admin, user.id, courseId))) return jsonError(409, 'Complete all lessons before taking the quiz.')

  const { data: questions } = await admin.from('quiz_questions').select('id, question_type, options, min_words').eq('course_id', courseId).order('sort_order')
  if (!questions?.length) return jsonError(400, 'This course has no quiz.')
  const hasEssay = questions.some(q => q.question_type === 'essay')

  const { data: previous } = await admin.from('quiz_attempts').select('status, passed').eq('user_id', user.id).eq('course_id', courseId)
  if (previous?.some(a => a.status === 'pending_review')) return jsonError(409, 'Your previous attempt is still waiting for review.')
  if (hasEssay && previous?.some(a => a.passed)) return jsonError(409, 'You have already passed this quiz.')

  const body = await readJsonBody(req)
  const raw = (body.answers && typeof body.answers === 'object' ? body.answers : {}) as Record<string, unknown>
  const { data: keys } = await admin.from('quiz_answer_keys').select('question_id, correct_index').in('question_id', questions.map(q => q.id))
  const keyMap = new Map((keys ?? []).map(k => [k.question_id, k.correct_index]))

  const answers: Record<string, number | string> = {}
  const mcResults: Record<string, boolean> = {}
  for (const q of questions) {
    const a = raw[q.id]
    if (q.question_type === 'essay') {
      const text = typeof a === 'string' ? a.trim() : ''
      if (!text) return jsonError(400, 'Answer every essay question.')
      if (text.length > 5000) return jsonError(400, 'Essay answers are limited to 5,000 characters.')
      if (q.min_words && wordCount(text) < q.min_words) return jsonError(400, `An essay answer needs at least ${q.min_words} words.`)
      answers[q.id] = text
    } else {
      if (!Number.isInteger(a) || (a as number) < 0 || (a as number) >= (q.options?.length ?? 0)) return jsonError(400, 'Answer every multiple-choice question.')
      answers[q.id] = a as number
      mcResults[q.id] = a === keyMap.get(q.id)
    }
  }
  const mcCorrect = Object.values(mcResults).filter(Boolean).length
  const score = hasEssay ? null : Math.round((mcCorrect / questions.length) * 100)
  const passed = score != null && score >= course.pass_score

  const { data: attempt, error } = await admin.from('quiz_attempts').insert({
    user_id: user.id, course_id: courseId, answers, mc_results: mcResults, mc_correct: mcCorrect,
    question_count: questions.length, score, passed, status: hasEssay ? 'pending_review' : 'graded',
  }).select().single()
  if (error) return jsonError(400, error.message)
  const assignment = await recomputeAssignment(admin, user.id, courseId)
  return Response.json({
    attempt, assignment, status: attempt.status, score, passed, pass_score: course.pass_score,
    correct: mcCorrect, total: questions.length, results: mcResults,
  })
}
