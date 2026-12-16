import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { PersonClient } from './person-client'

export const dynamic = 'force-dynamic'

export default async function PersonPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params
  if (!/^[0-9a-f-]{36}$/i.test(userId)) notFound()
  const supabase = await createClient()
  const { data: person } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
  if (!person) notFound()
  const [{ data: courses }, { data: assignments }, { data: attempts }] = await Promise.all([
    supabase.from('courses').select('*').order('sort_order'),
    supabase.from('course_assignments').select('*').eq('user_id', userId),
    supabase.from('quiz_attempts').select('course_id, score, passed, created_at').eq('user_id', userId).order('created_at', { ascending: false }),
  ])
  return <PersonClient person={person} courses={courses ?? []} assignments={assignments ?? []} attempts={attempts ?? []} />
}
