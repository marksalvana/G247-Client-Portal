import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { isHrProfile } from '@/lib/portal'
import { authorsFor } from '@/lib/discussions/server'
import { TopicClient } from './topic-client'
import type { DiscussionComment, DiscussionTopic } from '@/types'

export const dynamic = 'force-dynamic'

export default async function TopicPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login?portal=employee')

  const [{ data: topic }, { data: comments }, { data: profile }] = await Promise.all([
    supabase.from('discussion_topics').select('*').eq('id', id).maybeSingle(),
    supabase.from('discussion_comments').select('*').eq('topic_id', id).order('created_at'),
    supabase.from('profiles').select('role, is_hr, employee_status').eq('id', user.id).single(),
  ])
  if (!topic) notFound()
  const list = (comments ?? []) as DiscussionComment[]
  const [authors, { data: topicVote }, { data: commentVotes }] = await Promise.all([
    authorsFor(createAdminClient(), [topic.author_id, ...list.map(c => c.author_id)]),
    supabase.from('discussion_votes').select('value').eq('topic_id', id).maybeSingle(),
    list.length ? supabase.from('discussion_votes').select('comment_id, value').in('comment_id', list.map(c => c.id)) : Promise.resolve({ data: [] }),
  ])

  return (
    <TopicClient
      meId={user.id}
      isHr={isHrProfile(profile)}
      topic={topic as DiscussionTopic}
      comments={list}
      authors={authors}
      myTopicVote={(topicVote?.value ?? 0) as -1 | 0 | 1}
      myCommentVotes={Object.fromEntries((commentVotes ?? []).map(v => [v.comment_id as string, v.value as number]))}
    />
  )
}
