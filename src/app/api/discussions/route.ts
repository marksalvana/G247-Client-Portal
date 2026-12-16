import { requireEmployeeApi } from '@/lib/leave/server'
import { jsonError } from '@/lib/lms/server'
import { readJsonBody } from '@/lib/lms/shared'
import { DISCUSSION_CATEGORY_IDS, DISCUSSION_LIMITS as L } from '@/lib/discussions/shared'
import { createdToday, text } from '@/lib/discussions/server'
import type { DiscussionCategory } from '@/types'

export const dynamic = 'force-dynamic'

// Start a topic. Body: { title, body, category }
export async function POST(req: Request) {
  const ctx = await requireEmployeeApi()
  if ('error' in ctx) return ctx.error
  const { admin, user } = ctx
  const b = await readJsonBody(req)
  const title = text(b.title), body = text(b.body)
  const category = (b.category ?? 'general') as DiscussionCategory
  if (title.length < L.titleMin) return jsonError(400, `Give your topic a title (at least ${L.titleMin} characters).`)
  if (title.length > L.titleMax) return jsonError(400, `The title is too long (max ${L.titleMax} characters).`)
  if (!body) return jsonError(400, 'Write something to start the discussion.')
  if (body.length > L.bodyMax) return jsonError(400, `The post is too long (max ${L.bodyMax} characters).`)
  if (!DISCUSSION_CATEGORY_IDS.includes(category)) return jsonError(400, 'Choose a category.')
  if (await createdToday(admin, 'discussion_topics', user.id) >= L.topicsPerDay) return jsonError(429, 'You’ve started a lot of topics today — try again tomorrow.')

  const { data, error } = await admin.from('discussion_topics').insert({ author_id: user.id, title, body, category }).select().single()
  if (error) return jsonError(400, error.message)
  return Response.json({ topic: data })
}
