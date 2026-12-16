import type { SupabaseClient } from '@supabase/supabase-js'
import { requireHrApi } from '@/lib/leave/server'
import { jsonError } from '@/lib/lms/server'
import { readJsonBody } from '@/lib/lms/shared'
import { parseAnnouncement } from '@/lib/announcements/server'
import { announcementState } from '@/lib/announcements/shared'
import type { Announcement } from '@/types'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function load(admin: SupabaseClient, id: string) {
  if (!UUID.test(id)) return null
  const { data } = await admin.from('announcements').select('*').eq('id', id).maybeSingle()
  return data as Announcement | null
}

// HR edits an announcement, or ends it now. Body: { action: 'end' } or any of
// { title, body, important, starts_at, ends_at }.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHrApi()
  if ('error' in ctx) return ctx.error
  const { admin, user } = ctx
  const { id } = await params
  const current = await load(admin, id)
  if (!current) return jsonError(404, 'Announcement not found')
  const body = await readJsonBody(req)

  let fields: Record<string, unknown>
  if (body.action === 'end') {
    const state = announcementState(current)
    if (state === 'ended') return jsonError(409, 'This announcement has already ended.')
    if (state === 'scheduled') return jsonError(409, 'This announcement hasn’t started yet — edit its dates or delete it instead.')
    fields = { ends_at: new Date().toISOString() }
  } else {
    const parsed = parseAnnouncement(body, { creating: false, current })
    if (parsed.error) return parsed.error
    fields = parsed.fields
    if (!Object.keys(fields).length) return jsonError(400, 'Nothing to update.')
  }

  const { data, error } = await admin.from('announcements').update({ ...fields, updated_by: user.id }).eq('id', id).select().single()
  if (error) return jsonError(400, error.message)
  return Response.json({ announcement: data })
}

// HR deletes an announcement (e.g. posted by mistake).
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHrApi()
  if ('error' in ctx) return ctx.error
  const { admin } = ctx
  const { id } = await params
  if (!(await load(admin, id))) return jsonError(404, 'Announcement not found')
  const { error } = await admin.from('announcements').delete().eq('id', id)
  if (error) return jsonError(400, error.message)
  return Response.json({ ok: true })
}
