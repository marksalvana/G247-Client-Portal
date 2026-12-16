import { createClient } from '@/lib/supabase/server'
import { CoursesAdminClient } from './courses-admin-client'

export const dynamic = 'force-dynamic'

export default async function ManageCoursesPage() {
  const supabase = await createClient()
  const [{ data: courses }, { data: lessons }, { data: questions }, { data: assignments }] = await Promise.all([
    supabase.from('courses').select('*').order('sort_order'),
    supabase.from('lessons').select('id, course_id'),
    supabase.from('quiz_questions').select('id, course_id'),
    supabase.from('course_assignments').select('course_id, status, due_date'),
  ])
  const stats = Object.fromEntries((courses ?? []).map(c => {
    const a = (assignments ?? []).filter(x => x.course_id === c.id)
    return [c.id, {
      lessons: (lessons ?? []).filter(l => l.course_id === c.id).length,
      questions: (questions ?? []).filter(q => q.course_id === c.id).length,
      assigned: a.length,
      completed: a.filter(x => x.status === 'completed').length,
    }]
  }))
  return <CoursesAdminClient courses={courses ?? []} stats={stats} />
}
