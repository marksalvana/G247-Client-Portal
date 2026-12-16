import { requireEmployeeApi } from '@/lib/leave/server'
import { jsonError } from '@/lib/lms/server'
import { readJsonBody } from '@/lib/lms/shared'
import { loadComment, loadTopic } from '@/lib/discussions/server'

export const dynamic = 'force-dynamic'

// Vote on a topic or a comment. Body: { topic_id | comment_id, value: 1 | -1 | 0 }
// (0 removes the vote). One vote per person per item; not on your own posts.
// Returns the item's new counts and your vote.
export async function POST(req: Request) {
  const ctx = await requireEmployeeApi()
  if ('error' in ctx) return ctx.error
  const { admin, user } = ctx
  const b = await readJsonBody(req)
  const value = b.value
  if (value !== 1 && value !== -1 && value !== 0) return jsonError(400, 'Vote must be 1, -1 or 0.')
  if ((b.topic_id == null) === (b.comment_id == null)) return jsonError(400, 'Vote on either a topic or a comment.')

  const kind = b.topic_id != null ? 'topic' : 'comment'
  const target = kind === 'topic' ? await loadTopic(admin, b.topic_id) : await loadComment(admin, b.comment_id)
  if (!target) return jsonError(404, `${kind === 'topic' ? 'Topic' : 'Comment'} not found`)
  if ('deleted_at' in target && target.deleted_at) return jsonError(409, 'This comment was deleted.')
  if (target.author_id === user.id) return jsonError(403, 'You can’t vote on your own posts.')

  const column = kind === 'topic' ? 'topic_id' : 'comment_id'
  const table = kind === 'topic' ? 'discussion_topics' : 'discussion_comments'
  const { data: existing } = await admin.from('discussion_votes').select('id, value').eq('user_id', user.id).eq(column, target.id).maybeSingle()
  if (value === 0) {
    if (existing) await admin.from('discussion_votes').delete().eq('id', existing.id)
  } else if (existing) {
    if (existing.value !== value) await admin.from('discussion_votes').update({ value }).eq('id', existing.id)
  } else {
    const { error } = await admin.from('discussion_votes').insert({ user_id: user.id, [column]: target.id, value })
    // A double click can race: the unique index keeps one vote; apply the value to it.
    if (error?.code === '23505') await admin.from('discussion_votes').update({ value }).eq('user_id', user.id).eq(column, target.id)
    else if (error) return jsonError(400, error.message)
  }
  const { data: counts } = await admin.from(table).select('score, upvotes, downvotes').eq('id', target.id).single()
  return Response.json({ ...counts, my_vote: value })
}
