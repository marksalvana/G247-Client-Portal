// Performance review rules for the /api/hr/performance routes (server only).
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { jsonError } from '@/lib/lms/server'
import { isISODate } from '@/lib/leave/shared'
import { COMPETENCY_IDS, REVIEW_LIMITS as L, REVIEW_TYPE_IDS } from '@/lib/performance/shared'
import type { PerformanceReview, Profile } from '@/types'

export const STAFF = ['superadmin', 'pm', 'employee']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)

// May `actor` (HR) record reviews for `employee`? Not for themselves, not for
// client accounts, and only a super admin may review a super admin.
export function reviewTargetError(actor: Profile, employee: Pick<Profile, 'id' | 'role'> | null) {
  if (!employee || !STAFF.includes(employee.role)) return jsonError(404, 'Employee not found')
  if (employee.id === actor.id) return jsonError(403, 'You can’t record or change your own performance review — another HR team member must do it.')
  if (employee.role === 'superadmin' && actor.role !== 'superadmin') return jsonError(403, 'Only a super admin can review a super admin.')
  return null
}

export async function loadReview(admin: SupabaseClient, id: string) {
  if (!isUuid(id)) return null
  const { data } = await admin.from('performance_reviews').select('*').eq('id', id).maybeSingle()
  return data as PerformanceReview | null
}

type Fields = Partial<Pick<PerformanceReview, 'review_type' | 'period_start' | 'period_end' | 'review_date' | 'reviewer_id' | 'reviewer_name'
  | 'overall_rating' | 'ratings' | 'summary' | 'strengths' | 'improvements' | 'goals'>>

// Validate the review fields present in `body` (all core fields when creating).
// `current` is the stored review when editing. Returns { fields } or { error }.
export async function parseReview(admin: SupabaseClient, body: Record<string, unknown>, { creating, employeeId, current }: {
  creating: boolean; employeeId: string; current?: PerformanceReview
}): Promise<{ fields: Fields; error?: undefined } | { error: Response; fields?: undefined }> {
  const f: Fields = {}
  const err = (m: string) => ({ error: jsonError(400, m) })

  if (creating || 'review_type' in body) {
    if (!REVIEW_TYPE_IDS.includes(body.review_type as never)) return err('Choose the type of review.')
    f.review_type = body.review_type as Fields['review_type']
  }
  for (const key of ['period_start', 'period_end', 'review_date'] as const) {
    if (!creating && !(key in body)) continue
    if (!isISODate(body[key])) return err(key === 'review_date' ? 'Enter the review date.' : 'Enter the review period.')
    f[key] = body[key] as string
  }
  const start = f.period_start ?? current?.period_start, end = f.period_end ?? current?.period_end
  if (start && end && end < start) return err('The review period must end on or after its start.')

  if (creating || 'reviewer_id' in body) {
    if (!isUuid(body.reviewer_id)) return err('Choose who conducted the review.')
    if (body.reviewer_id === employeeId) return err('The reviewer can’t be the employee being reviewed.')
    const { data: reviewer } = await admin.from('profiles').select('id, name, role').eq('id', body.reviewer_id).in('role', STAFF).maybeSingle()
    if (!reviewer) return err('Choose who conducted the review.')
    f.reviewer_id = reviewer.id
    f.reviewer_name = reviewer.name
  }

  if ('overall_rating' in body) {
    const v = body.overall_rating
    if (v === null || v === '') f.overall_rating = null
    else if (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 5) f.overall_rating = v as number
    else return err('The overall rating must be from 1 to 5.')
  }
  if ('ratings' in body) {
    const r = body.ratings
    if (!r || typeof r !== 'object' || Array.isArray(r)) return err('Invalid competency ratings.')
    const clean: Record<string, number> = {}
    for (const [k, v] of Object.entries(r as Record<string, unknown>)) {
      if (!COMPETENCY_IDS.includes(k)) return err(`Unknown competency “${k}”.`)
      if (v === null || v === '') continue                       // not rated
      if (!Number.isInteger(v) || (v as number) < 1 || (v as number) > 5) return err('Competency ratings must be from 1 to 5.')
      clean[k] = v as number
    }
    f.ratings = clean
  }
  for (const key of ['summary', 'strengths', 'improvements', 'goals'] as const) {
    if (!(key in body)) continue
    const v = typeof body[key] === 'string' ? (body[key] as string).trim() : ''
    if (v.length > L.textMax) return err(`${key[0].toUpperCase() + key.slice(1)} is too long (max ${L.textMax} characters).`)
    f[key] = v || null
  }
  return { fields: f }
}
