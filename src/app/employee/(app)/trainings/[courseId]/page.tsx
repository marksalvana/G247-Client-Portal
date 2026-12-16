import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { CoursePlayer } from './course-player'

export const dynamic = 'force-dynamic'

export default async function CoursePage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params
  if (!/^[0-9a-f-]{36}$/i.test(courseId)) notFound()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login?portal=employee')

  // RLS: employees only see published courses; answers live in a table they can't read.
  const { data: course } = await supabase.from('courses').select('*').eq('id', courseId).maybeSingle()
  if (!course || !course.is_published) notFound()

  const [{ data: lessons }, { data: questions }, { data: assignment }, { data: progress }, { data: attempts }] = await Promise.all([
    supabase.from('lessons').select('*').eq('course_id', courseId).order('sort_order'),
    supabase.from('quiz_questions').select('id, question, options, sort_order, question_type, min_words').eq('course_id', courseId).order('sort_order'),
    supabase.from('course_assignments').select('*').eq('course_id', courseId).eq('user_id', user.id).maybeSingle(),
    supabase.from('lesson_progress').select('lesson_id').eq('course_id', courseId).eq('user_id', user.id),
    supabase.from('quiz_attempts').select('id, score, passed, status, answers, mc_results, essay_grades, feedback, mc_correct, question_count, created_at, reviewed_at').eq('course_id', courseId).eq('user_id', user.id).order('created_at', { ascending: false }),
  ])

  return (
    <CoursePlayer
      course={course}
      lessons={lessons ?? []}
      questions={questions ?? []}
      initialAssignment={assignment ?? null}
      initialCompleted={(progress ?? []).map(p => p.lesson_id)}
      attempts={attempts ?? []}
    />
  )
}
