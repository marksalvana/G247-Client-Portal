import { createClient } from '@/lib/supabase/server'
import { ReviewsClient, type ReviewAttempt } from './reviews-client'

export const dynamic = 'force-dynamic'

// Quiz Reviews (HR): essay answers waiting for review + recently reviewed.
export default async function QuizReviewsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const [{ data: pending }, { data: recent }] = await Promise.all([
    supabase.from('quiz_attempts').select('*').eq('status', 'pending_review').order('created_at'),
    supabase.from('quiz_attempts').select('*').eq('status', 'graded').not('reviewed_at', 'is', null).order('reviewed_at', { ascending: false }).limit(15),
  ])
  const attempts = [...(pending ?? []), ...(recent ?? [])] as ReviewAttempt[]
  const userIds = [...new Set(attempts.flatMap(a => [a.user_id, a.reviewed_by].filter(Boolean) as string[]))]
  const courseIds = [...new Set(attempts.map(a => a.course_id))]
  const [{ data: people }, { data: courses }, { data: questions }] = await Promise.all([
    userIds.length ? supabase.from('profiles').select('id, name, email, avatar_initials, job_title').in('id', userIds) : Promise.resolve({ data: [] }),
    courseIds.length ? supabase.from('courses').select('id, title, pass_score').in('id', courseIds) : Promise.resolve({ data: [] }),
    courseIds.length ? supabase.from('quiz_questions').select('*').in('course_id', courseIds).order('sort_order') : Promise.resolve({ data: [] }),
  ])
  const qIds = (questions ?? []).map((q: { id: string }) => q.id)
  const { data: keys } = qIds.length
    ? await supabase.from('quiz_answer_keys').select('question_id, correct_index, rubric').in('question_id', qIds)
    : { data: [] }

  return (
    <ReviewsClient
      meId={user!.id}
      pending={(pending ?? []) as ReviewAttempt[]}
      recent={(recent ?? []) as ReviewAttempt[]}
      people={people ?? []}
      courses={courses ?? []}
      questions={questions ?? []}
      keys={keys ?? []}
    />
  )
}
