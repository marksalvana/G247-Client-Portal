import { requireEmployeeApi } from '@/lib/leave/server'
import { jsonError } from '@/lib/lms/server'
import { readJsonBody } from '@/lib/lms/shared'
import { isHrProfile } from '@/lib/portal'
import { DISCUSSION_CATEGORY_IDS, DISCUSSION_LIMITS as L } from '@/lib/discussions/shared'
import { loadTopic, text } from '@/lib/discussions/server'

export const dynamic = 'force-dynamic'

// Edit a topic. The author may change { title, body, category }; HR may
// { pinned, locked } (moderation). HR can't edit other people's words.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireEmployeeApi()
  if ('error' in ctx) return ctx.error
  const { admin, user, profile } = ctx
  const topic = await loadTopic(admin, (await params).id)
  if (!topic) return jsonError(404, 'Topic not found')
  const b = await readJsonBody(req)
  const update: Record<string, unknown> = {}

  if ('title' in b || 'body' in b || 'category' in b) {
    if (topic.author_id !== user.id) return jsonError(403, 'Only the author can edit this topic.')
    if ('title' in b) {
      const t = text(b.title)
      if (t.length < L.titleMin || t.length > L.titleMax) return jsonError(400, `The title must be ${L.titleMin}–${L.titleMax} characters.`)
      update.title = t
    }
    if ('body' in b) {
      const t = text(b.body)
      if (!t || t.length > L.bodyMax) return jsonError(400, `The post must be 1–${L.bodyMax} characters.`)
      update.body = t
    }
    if ('category' in b) {
      if (!DISCUSSION_CATEGORY_IDS.includes(b.category as never)) return jsonError(400, 'Choose a category.')
      update.category = b.category
    }
    const changed = (update.title !== undefined && update.title !== topic.title) || (update.body !== undefined && update.body !== topic.body)
    if (changed) update.edited_at = new Date().toISOString()   // shown as "edited"
  }
  if ('pinned' in b || 'locked' in b) {
    if (!isHrProfile(profile)) return jsonError(403, 'Only HR can pin or lock topics.')
    if ('pinned' in b) update.pinned = b.pinned === true
    if ('locked' in b) update.locked = b.locked === true
  }
  if (!Object.keys(update).length) return jsonError(400, 'Nothing to update.')
  const { data, error } = await admin.from('discussion_topics').update(update).eq('id', topic.id).select().single()
  if (error) return jsonError(400, error.message)
  return Response.json({ topic: data })
}

// Delete a topic and its comments: the author, or HR (moderation).
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireEmployeeApi()
  if ('error' in ctx) return ctx.error
  const { admin, user, profile } = ctx
  const topic = await loadTopic(admin, (await params).id)
  if (!topic) return jsonError(404, 'Topic not found')
  if (topic.author_id !== user.id && !isHrProfile(profile)) return jsonError(403, 'Only the author or HR can delete this topic.')
  await admin.from('discussion_topics').delete().eq('id', topic.id)
  return Response.json({ ok: true })
}
