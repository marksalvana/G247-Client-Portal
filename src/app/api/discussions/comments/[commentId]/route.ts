import { requireEmployeeApi } from '@/lib/leave/server'
import { jsonError } from '@/lib/lms/server'
import { readJsonBody } from '@/lib/lms/shared'
import { isHrProfile } from '@/lib/portal'
import { DISCUSSION_LIMITS as L } from '@/lib/discussions/shared'
import { loadComment, text } from '@/lib/discussions/server'

export const dynamic = 'force-dynamic'

// The author edits their comment. Body: { body }
export async function PATCH(req: Request, { params }: { params: Promise<{ commentId: string }> }) {
  const ctx = await requireEmployeeApi()
  if ('error' in ctx) return ctx.error
  const { admin, user } = ctx
  const comment = await loadComment(admin, (await params).commentId)
  if (!comment) return jsonError(404, 'Comment not found')
  if (comment.deleted_at) return jsonError(409, 'This comment was deleted.')
  if (comment.author_id !== user.id) return jsonError(403, 'Only the author can edit this comment.')
  const body = text((await readJsonBody(req)).body)
  if (!body) return jsonError(400, 'A comment can’t be empty — delete it instead.')
  if (body.length > L.commentMax) return jsonError(400, `The comment is too long (max ${L.commentMax} characters).`)
  if (body === comment.body) return Response.json({ comment })
  const { data, error } = await admin.from('discussion_comments').update({ body, edited_at: new Date().toISOString() }).eq('id', comment.id).select().single()
  if (error) return jsonError(400, error.message)
  return Response.json({ comment: data })
}

// Delete a comment: the author, or HR (moderation). A comment with replies
// becomes a "[deleted]" placeholder so the thread still makes sense; otherwise
// it's removed (and a placeholder parent left with no replies goes too).
export async function DELETE(_req: Request, { params }: { params: Promise<{ commentId: string }> }) {
  const ctx = await requireEmployeeApi()
  if ('error' in ctx) return ctx.error
  const { admin, user, profile } = ctx
  const comment = await loadComment(admin, (await params).commentId)
  if (!comment || comment.deleted_at) return jsonError(404, 'Comment not found')
  const isAuthor = comment.author_id === user.id
  if (!isAuthor && !isHrProfile(profile)) return jsonError(403, 'Only the author or HR can delete this comment.')

  const { count: replies } = await admin.from('discussion_comments').select('id', { count: 'exact', head: true }).eq('parent_id', comment.id)
  if (replies) {
    await admin.from('discussion_votes').delete().eq('comment_id', comment.id)
    await admin.from('discussion_comments').update({ body: '', deleted_at: new Date().toISOString(), deleted_by: isAuthor ? 'author' : 'moderator' }).eq('id', comment.id)
  } else {
    await admin.from('discussion_comments').delete().eq('id', comment.id)
    if (comment.parent_id) {
      // Tidy up a deleted parent that no longer has replies.
      const { count: left } = await admin.from('discussion_comments').select('id', { count: 'exact', head: true }).eq('parent_id', comment.parent_id)
      if (!left) await admin.from('discussion_comments').delete().eq('id', comment.parent_id).not('deleted_at', 'is', null)
    }
  }
  return Response.json({ ok: true })
}
