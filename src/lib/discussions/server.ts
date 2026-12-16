// Discussion board server helpers (service-role client — callers authenticate first).
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { DiscussionAuthor, DiscussionComment, DiscussionTopic } from '@/types'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)
export const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

export async function loadTopic(admin: SupabaseClient, id: unknown) {
  if (!isUuid(id)) return null
  const { data } = await admin.from('discussion_topics').select('*').eq('id', id).maybeSingle()
  return data as DiscussionTopic | null
}

export async function loadComment(admin: SupabaseClient, id: unknown) {
  if (!isUuid(id)) return null
  const { data } = await admin.from('discussion_comments').select('*').eq('id', id).maybeSingle()
  return data as DiscussionComment | null
}

// Names for post authors. Employees can't read other profiles under RLS, so
// the board looks them up here and exposes only these public fields.
export async function authorsFor(admin: SupabaseClient, ids: (string | null)[]): Promise<Record<string, DiscussionAuthor>> {
  const unique = [...new Set(ids.filter((x): x is string => !!x))]
  if (!unique.length) return {}
  const { data } = await admin.from('profiles').select('id, name, avatar_initials, job_title').in('id', unique)
  return Object.fromEntries((data ?? []).map(p => [p.id, p as DiscussionAuthor]))
}

// How many rows `userId` created in `table` in the last 24 hours (rate limits).
export async function createdToday(admin: SupabaseClient, table: 'discussion_topics' | 'discussion_comments', userId: string) {
  const { count } = await admin.from(table).select('id', { count: 'exact', head: true })
    .eq('author_id', userId).gte('created_at', new Date(Date.now() - 86_400_000).toISOString())
  return count ?? 0
}
