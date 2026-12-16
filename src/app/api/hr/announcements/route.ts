import { requireHrApi } from '@/lib/leave/server'
import { jsonError } from '@/lib/lms/server'
import { readJsonBody } from '@/lib/lms/shared'
import { parseAnnouncement } from '@/lib/announcements/server'

export const dynamic = 'force-dynamic'

// HR posts a company-wide announcement.
// Body: { title, body, important?, starts_at? (ISO; default now), ends_at? (ISO | null) }
export async function POST(req: Request) {
  const ctx = await requireHrApi()
  if ('error' in ctx) return ctx.error
  const { admin, user, profile } = ctx
  const parsed = parseAnnouncement(await readJsonBody(req), { creating: true })
  if (parsed.error) return parsed.error

  const { data, error } = await admin.from('announcements').insert({
    important: false,
    ends_at: null,
    ...parsed.fields,
    created_by: user.id,
    author_name: profile.name,
    updated_by: user.id,
  }).select().single()
  if (error) return jsonError(400, error.message)
  return Response.json({ announcement: data })
}
