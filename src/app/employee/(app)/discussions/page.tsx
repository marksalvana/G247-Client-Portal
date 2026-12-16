import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { authorsFor } from '@/lib/discussions/server'
import { DISCUSSION_CATEGORY_IDS, DISCUSSION_SORTS, cleanSearch, type DiscussionSort } from '@/lib/discussions/shared'
import { DiscussionsClient } from './discussions-client'
import type { DiscussionTopic } from '@/types'

export const dynamic = 'force-dynamic'

const PAGE_SIZE = 50

// Community → Discussion Board. RLS: every active Employee Portal user reads
// all topics; votes come back for the signed-in user only.
export default async function DiscussionsPage({ searchParams }: { searchParams: Promise<{ sort?: string; category?: string; q?: string; limit?: string }> }) {
  const sp = await searchParams
  const sort: DiscussionSort = DISCUSSION_SORTS.some(s => s.id === sp.sort) ? sp.sort as DiscussionSort : 'active'
  const category = DISCUSSION_CATEGORY_IDS.includes(sp.category as never) ? sp.category! : null
  const q = cleanSearch(sp.q ?? '')
  const limit = Math.min(500, Math.max(PAGE_SIZE, Number(sp.limit) || PAGE_SIZE))

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login?portal=employee')

  let query = supabase.from('discussion_topics').select('*').order('pinned', { ascending: false })
  query = sort === 'top' ? query.order('score', { ascending: false }).order('last_activity_at', { ascending: false })
    : sort === 'new' ? query.order('created_at', { ascending: false })
    : query.order('last_activity_at', { ascending: false })
  if (category) query = query.eq('category', category)
  if (q) query = query.or(`title.ilike."*${q}*",body.ilike."*${q}*"`)
  const { data } = await query.limit(limit + 1)
  const topics = (data ?? []) as DiscussionTopic[]
  const shown = topics.slice(0, limit)

  const [authors, { data: votes }] = await Promise.all([
    authorsFor(createAdminClient(), shown.map(t => t.author_id)),
    shown.length ? supabase.from('discussion_votes').select('topic_id, value').in('topic_id', shown.map(t => t.id)) : Promise.resolve({ data: [] }),
  ])

  return (
    <DiscussionsClient
      meId={user.id}
      topics={shown}
      hasMore={topics.length > limit}
      limit={limit}
      authors={authors}
      myVotes={Object.fromEntries((votes ?? []).map(v => [v.topic_id as string, v.value as number]))}
      sort={sort}
      category={category}
      q={q}
    />
  )
}
