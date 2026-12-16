import { requireEmployeeApi } from '@/lib/leave/server'
import { jsonError } from '@/lib/lms/server'
import { readJsonBody } from '@/lib/lms/shared'
import { isHrProfile } from '@/lib/portal'
import { DISCUSSION_LIMITS as L } from '@/lib/discussions/shared'
import { createdToday, isUuid, loadComment, loadTopic, text } from '@/lib/discussions/server'

export const dynamic = 'force-dynamic'

// Comment on a topic, or reply to a comment. Body: { body, parent_id? }
// Replies are one level deep: replying to a reply joins the same thread.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireEmployeeApi()
  if ('error' in ctx) return ctx.error
  const { admin, user, profile } = ctx
  const topic = await loadTopic(admin, (await params).id)
  if (!topic) return jsonError(404, 'Topic not found')
  if (topic.locked && !isHrProfile(profile)) return jsonError(409, 'This topic is locked — no new comments.')

  const b = await readJsonBody(req)
  const body = text(b.body)
  if (!body) return jsonError(400, 'Write a comment first.')
  if (body.length > L.commentMax) return jsonError(400, `The comment is too long (max ${L.commentMax} characters).`)

  let parentId: string | null = null
  if (b.parent_id != null && b.parent_id !== '') {
    if (!isUuid(b.parent_id)) return jsonError(400, 'Invalid comment to reply to.')
    const parent = await loadComment(admin, b.parent_id)
    if (!parent || parent.topic_id !== topic.id) return jsonError(404, 'The comment you’re replying to was not found.')
    if (parent.deleted_at) return jsonError(409, 'That comment was deleted — you can’t reply to it.')
    parentId = parent.parent_id ?? parent.id
  }
  if (await createdToday(admin, 'discussion_comments', user.id) >= L.commentsPerDay) return jsonError(429, 'You’ve posted a lot of comments today — try again tomorrow.')

  const { data, error } = await admin.from('discussion_comments')
    .insert({ topic_id: topic.id, parent_id: parentId, author_id: user.id, body }).select().single()
  if (error) return jsonError(400, error.message)
  return Response.json({ comment: data })
}
