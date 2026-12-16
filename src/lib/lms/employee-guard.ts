import 'server-only'
import { getSessionProfile, jsonError } from '@/lib/lms/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { isEmployeeRole } from '@/lib/portal'

// Authenticated employee + a published course → { user, admin, course, assignment }
export async function employeeCourseContext(courseId: string, { requireAssignment = true } = {}) {
  const { user, profile } = await getSessionProfile()
  if (!user || !profile) return { error: jsonError(401, 'Unauthorized') }
  if (!isEmployeeRole(profile.role) || profile.employee_status === 'inactive') return { error: jsonError(403, 'Employee access required') }
  const admin = createAdminClient()
  const { data: course } = await admin.from('courses').select('*').eq('id', courseId).eq('is_published', true).maybeSingle()
  if (!course) return { error: jsonError(404, 'Course not found') }
  const { data: assignment } = await admin.from('course_assignments').select('*')
    .eq('course_id', courseId).eq('user_id', user.id).maybeSingle()
  if (requireAssignment && !assignment) return { error: jsonError(403, 'You are not enrolled in this course') }
  return { user, profile, admin, course, assignment }
}

export async function allLessonsDone(admin: ReturnType<typeof createAdminClient>, userId: string, courseId: string) {
  const [{ count: total }, { count: done }] = await Promise.all([
    admin.from('lessons').select('id', { count: 'exact', head: true }).eq('course_id', courseId),
    admin.from('lesson_progress').select('lesson_id', { count: 'exact', head: true }).eq('user_id', userId).eq('course_id', courseId),
  ])
  return (done ?? 0) >= (total ?? 0)
}
