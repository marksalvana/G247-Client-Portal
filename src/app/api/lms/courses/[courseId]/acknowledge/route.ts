import { employeeCourseContext, allLessonsDone } from '@/lib/lms/employee-guard'
import { jsonError, recomputeAssignment } from '@/lib/lms/server'

export const dynamic = 'force-dynamic'

// Policy sign-off ("I have read and agree …"). Requires the lessons (and the
// quiz, if any) to be complete first.
export async function POST(_req: Request, { params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params
  const ctx = await employeeCourseContext(courseId)
  if ('error' in ctx) return ctx.error
  const { admin, user, course, assignment } = ctx

  if (!course.requires_acknowledgement) return jsonError(400, 'This course does not require an acknowledgement.')
  if (!(await allLessonsDone(admin, user.id, courseId))) return jsonError(409, 'Complete all lessons before signing the acknowledgement.')
  const { count: questionCount } = await admin.from('quiz_questions').select('id', { count: 'exact', head: true }).eq('course_id', courseId)
  if ((questionCount ?? 0) > 0) {
    const { count: passes } = await admin.from('quiz_attempts').select('id', { count: 'exact', head: true })
      .eq('user_id', user.id).eq('course_id', courseId).eq('passed', true)
    if (!passes) return jsonError(409, 'Pass the quiz before signing the acknowledgement.')
  }
  if (!assignment!.acknowledged_at) {
    await admin.from('course_assignments').update({ acknowledged_at: new Date().toISOString() }).eq('id', assignment!.id)
  }
  const updated = await recomputeAssignment(admin, user.id, courseId)
  return Response.json({ assignment: updated })
}
