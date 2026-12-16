import { employeeCourseContext } from '@/lib/lms/employee-guard'
import { jsonError } from '@/lib/lms/server'

export const dynamic = 'force-dynamic'

// Start a course: marks an assignment as started, or self-enrols in an
// optional (published) course that wasn't assigned.
export async function POST(_req: Request, { params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params
  const ctx = await employeeCourseContext(courseId, { requireAssignment: false })
  if ('error' in ctx) return ctx.error
  const { admin, user, assignment } = ctx
  const now = new Date().toISOString()
  if (!assignment) {
    const { data, error } = await admin.from('course_assignments')
      .insert({ course_id: courseId, user_id: user.id, assigned_by: user.id, status: 'in_progress', started_at: now })
      .select().single()
    if (error) return jsonError(400, error.message)
    return Response.json({ assignment: data })
  }
  if (assignment.started_at) return Response.json({ assignment })
  const { data } = await admin.from('course_assignments')
    .update({ started_at: now, status: assignment.status === 'completed' ? 'completed' : 'in_progress' })
    .eq('id', assignment.id).select().single()
  return Response.json({ assignment: data })
}
