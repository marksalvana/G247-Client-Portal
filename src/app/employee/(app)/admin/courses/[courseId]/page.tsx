import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { CourseEditor } from './course-editor'

export const dynamic = 'force-dynamic'

export default async function EditCoursePage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params
  if (!/^[0-9a-f-]{36}$/i.test(courseId)) notFound()
  const supabase = await createClient()
  const { data: course } = await supabase.from('courses').select('*').eq('id', courseId).maybeSingle()
  if (!course) notFound()
  const [{ data: lessons }, { data: questions }, { data: assignments }] = await Promise.all([
    supabase.from('lessons').select('*').eq('course_id', courseId).order('sort_order'),
    supabase.from('quiz_questions').select('*').eq('course_id', courseId).order('sort_order'),
    supabase.from('course_assignments').select('*').eq('course_id', courseId),
  ])
  const qIds = (questions ?? []).map(q => q.id)
  const userIds = (assignments ?? []).map(a => a.user_id)
  const [{ data: keys }, { data: people }] = await Promise.all([
    qIds.length ? supabase.from('quiz_answer_keys').select('*').in('question_id', qIds) : Promise.resolve({ data: [] as { question_id: string; correct_index: number | null; rubric: string | null }[] }),
    userIds.length ? supabase.from('profiles').select('id, name, email, avatar_initials').in('id', userIds) : Promise.resolve({ data: [] as { id: string; name: string; email: string; avatar_initials: string }[] }),
  ])
  return (
    <CourseEditor
      course={course}
      lessons={lessons ?? []}
      questions={(questions ?? []).map(q => {
        const key = (keys ?? []).find(k => k.question_id === q.id)
        return { ...q, correct_index: key?.correct_index ?? 0, rubric: key?.rubric ?? '' }
      })}
      assignments={(assignments ?? []).map(a => ({ ...a, person: (people ?? []).find(p => p.id === a.user_id) ?? null }))}
    />
  )
}
