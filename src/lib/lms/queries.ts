import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Course, CourseAssignment } from '@/types'

// The signed-in user's assignments joined to courses they can see (RLS hides
// unpublished courses from employees, so those assignments drop out).
export async function myAssignments(supabase: SupabaseClient, userId: string) {
  const [{ data: assignments }, { data: courses }] = await Promise.all([
    supabase.from('course_assignments').select('*').eq('user_id', userId),
    supabase.from('courses').select('*').eq('is_published', true).order('sort_order'),
  ])
  const byId = new Map((courses ?? []).map((c: Course) => [c.id, c]))
  const rows = (assignments ?? [])
    .filter((a: CourseAssignment) => byId.has(a.course_id))
    .map((a: CourseAssignment) => ({ assignment: a, course: byId.get(a.course_id)! }))
  return { rows, courses: (courses ?? []) as Course[] }
}

// Overdue first, then by due date, then course order.
export function sortForWork<T extends { assignment: CourseAssignment; course: Course }>(rows: T[]) {
  return [...rows].sort((x, y) =>
    (x.assignment.due_date ?? '9999') .localeCompare(y.assignment.due_date ?? '9999') || x.course.sort_order - y.course.sort_order)
}
