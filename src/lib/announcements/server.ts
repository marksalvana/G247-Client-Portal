// Announcement validation for /api/hr/announcements (server only).
import 'server-only'
import { jsonError } from '@/lib/lms/server'
import { ANNOUNCEMENT_LIMITS as L } from '@/lib/announcements/shared'

type Fields = { title?: string; body?: string; important?: boolean; starts_at?: string; ends_at?: string | null }

const isTimestamp = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) && !isNaN(Date.parse(v))

// Validate the fields present in `body`. `current` is the stored row when
// editing (used to check the start/end window). Returns { fields } or { error }.
export function parseAnnouncement(body: Record<string, unknown>, { creating, current }: {
  creating: boolean; current?: { starts_at: string; ends_at: string | null }
}): { fields: Fields; error?: undefined } | { error: Response; fields?: undefined } {
  const f: Fields = {}
  const err = (m: string) => ({ error: jsonError(400, m) })

  if (creating || 'title' in body) {
    const t = typeof body.title === 'string' ? body.title.trim() : ''
    if (!t) return err('Add a title.')
    if (t.length > L.titleMax) return err(`The title is too long (max ${L.titleMax} characters).`)
    f.title = t
  }
  if (creating || 'body' in body) {
    const b = typeof body.body === 'string' ? body.body.trim() : ''
    if (!b) return err('Write the announcement.')
    if (b.length > L.bodyMax) return err(`The announcement is too long (max ${L.bodyMax} characters).`)
    f.body = b
  }
  if ('important' in body) f.important = body.important === true

  if ('starts_at' in body && body.starts_at != null && body.starts_at !== '') {
    if (!isTimestamp(body.starts_at)) return err('Enter a valid start date and time.')
    f.starts_at = new Date(body.starts_at).toISOString()
  } else if (creating) {
    f.starts_at = new Date().toISOString()          // post now
  }
  if ('ends_at' in body) {
    if (body.ends_at == null || body.ends_at === '') f.ends_at = null
    else if (!isTimestamp(body.ends_at)) return err('Enter a valid end date and time.')
    else f.ends_at = new Date(body.ends_at).toISOString()
  }

  const start = f.starts_at ?? current?.starts_at
  const end = 'ends_at' in f ? f.ends_at : current?.ends_at
  if (creating && end && Date.parse(end) <= Date.now()) return err('The end must be in the future.')
  if (start && end && Date.parse(end) <= Date.parse(start)) return err('The end must be after the start.')
  return { fields: f }
}
