// Server-side employee-concern rules. The /api/concerns/* routes write with the
// service role, so they must apply the same visibility rules as the RLS
// policies in migration 022 — that's what concernForActor() does.
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { jsonError } from '@/lib/lms/server'
import { isHrProfile } from '@/lib/portal'
import type { EmployeeConcern, Profile } from '@/types'

export type ConcernActor = 'reporter' | 'handler'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)

// Who is `profile` to this concern?
//   reporter — they filed it (HR who file a report are treated as reporters:
//              they can't handle it or read its internal notes)
//   handler  — HR, and the report isn't about them
//   null     — no access (the API answers 404 so it doesn't reveal that the
//              report exists, e.g. to the person it's about)
export function actorFor(concern: Pick<EmployeeConcern, 'reporter_id' | 'subject_user_id'>, profile: Profile): ConcernActor | null {
  if (concern.reporter_id && concern.reporter_id === profile.id) return 'reporter'
  if (isHrProfile(profile) && concern.subject_user_id !== profile.id) return 'handler'
  return null
}

export async function concernForActor(admin: SupabaseClient, id: string, profile: Profile):
  Promise<{ concern: EmployeeConcern; actor: ConcernActor; error?: undefined } | { error: Response; concern?: undefined; actor?: undefined }> {
  if (!isUuid(id)) return { error: jsonError(404, 'Concern not found') }
  const { data } = await admin.from('employee_concerns').select('*').eq('id', id).maybeSingle()
  const concern = data as EmployeeConcern | null
  const actor = concern ? actorFor(concern, profile) : null
  if (!concern || !actor) return { error: jsonError(404, 'Concern not found') }
  return { concern, actor }
}

// Trimmed string from an unknown body value, or '' when it isn't a string.
export const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
