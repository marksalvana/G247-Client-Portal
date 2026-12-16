// Initiatives planning rules for pages and /api/initiatives/* (server only).
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { jsonError } from '@/lib/lms/server'
import { INITIATIVE_LIMITS as L, OPEN_STATUSES, rolloverWeek, type Person } from '@/lib/initiatives/shared'
import type { Initiative, Profile } from '@/types'

type Admin = SupabaseClient

const STAFF = ['superadmin', 'pm', 'employee']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)

export type { Person }
const PERSON_COLS = 'id, name, email, role, avatar_initials, job_title, department, manager_id, employee_status'

export type Access = { owner: Person; isOwner: boolean; isSubscriber: boolean }

// What may `actor` do with `ownerId`'s initiatives? The owner edits; people the
// owner subscribed can view them and leave feedback. Nobody else (not the
// manager on record, not HR) sees them. null = not allowed (callers answer 404).
export async function initiativeAccess(admin: Admin, actor: Profile, ownerId: string): Promise<Access | null> {
  if (!isUuid(ownerId)) return null
  const { data: owner } = await admin.from('profiles').select(PERSON_COLS).eq('id', ownerId).in('role', STAFF).maybeSingle()
  if (!owner) return null
  if (owner.id === actor.id) return { owner: owner as Person, isOwner: true, isSubscriber: false }
  const { data: sub } = await admin.from('initiative_subscribers').select('owner_id').eq('owner_id', owner.id).eq('subscriber_id', actor.id).maybeSingle()
  if (!sub) return null
  return { owner: owner as Person, isOwner: false, isSubscriber: true }
}

// Active colleagues who subscribed `subscriberId` to their initiatives.
export async function subscribedOwners(admin: Admin, subscriberId: string) {
  const { data: subs } = await admin.from('initiative_subscribers').select('owner_id').eq('subscriber_id', subscriberId)
  const ids = (subs ?? []).map(s => s.owner_id as string)
  if (!ids.length) return []
  const { data } = await admin.from('profiles').select(PERSON_COLS).in('id', ids).in('role', STAFF).eq('employee_status', 'active').order('name')
  return (data ?? []) as Person[]
}

// Active staff who can be subscribed (everyone except `exceptId`).
export async function staffDirectory(admin: Admin, exceptId: string) {
  const { data } = await admin.from('profiles').select(PERSON_COLS).in('role', STAFF).eq('employee_status', 'active').neq('id', exceptId).order('name')
  return (data ?? []) as Person[]
}

// Carry every open initiative from weeks before `week` (default: where open
// initiatives belong now — next week from Sunday 11 pm) over to `week`. The
// old row stays in its week as 'carried_over'; the copy (same status and
// description) links back to it. Safe to run concurrently: carried_from_id is
// unique, so an initiative is only copied once. The database job
// initiatives_roll_over() (migration 030) does the same on a schedule; this
// covers anything it hasn't reached yet.
export async function rollOver(admin: Admin, ownerIds: string[], week = rolloverWeek()) {
  if (!ownerIds.length) return 0
  const { data: stale } = await admin.from('initiatives').select('*')
    .in('owner_id', ownerIds).in('status', OPEN_STATUSES).lt('week_start', week)
  const rows = (stale ?? []) as Initiative[]
  if (!rows.length) return 0
  const { error } = await admin.from('initiatives').upsert(rows.map(t => ({
    owner_id: t.owner_id, title: t.title, description: t.description, week_start: week, status: t.status,
    origin_week: t.origin_week, carried_from_id: t.id, carry_count: t.carry_count + 1,
  })), { onConflict: 'carried_from_id', ignoreDuplicates: true })
  if (error) throw new Error(`Carry-over failed: ${error.message}`)
  await admin.from('initiatives').update({ status: 'carried_over' }).in('id', rows.map(t => t.id)).in('status', OPEN_STATUSES)
  return rows.length
}

export async function loadInitiative(admin: Admin, id: unknown) {
  if (!isUuid(id)) return null
  const { data } = await admin.from('initiatives').select('*').eq('id', id).maybeSingle()
  return data as Initiative | null
}

const bad = (m: string) => ({ error: jsonError(400, m) })

export function parseTitle(v: unknown): { title: string; error?: undefined } | { error: Response; title?: undefined } {
  const t = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : ''
  if (!t) return bad('Describe the initiative.')
  if (t.length > L.titleMax) return bad(`The initiative is too long (max ${L.titleMax} characters).`)
  return { title: t }
}

export function parseDescription(v: unknown): { description: string; error?: undefined } | { error: Response; description?: undefined } {
  const d = typeof v === 'string' ? v.trim() : ''
  if (d.length > L.descriptionMax) return bad(`The details are too long (max ${L.descriptionMax} characters).`)
  return { description: d }
}
