// Server-side leave logic (service-role client) — callers authenticate first.
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { getSessionProfile, jsonError } from '@/lib/lms/server'
import { isEmployeeRole, isHrProfile } from '@/lib/portal'
import { summarizeBalance } from '@/lib/leave/shared'
import type { LeaveType, Profile } from '@/types'

type Admin = SupabaseClient

export { isHrProfile } from '@/lib/portal'

export async function requireEmployeeApi() {
  const { user, profile } = await getSessionProfile()
  if (!user || !profile) return { error: jsonError(401, 'Unauthorized') }
  if (!isEmployeeRole(profile.role) || profile.employee_status === 'inactive') return { error: jsonError(403, 'Employee access required') }
  return { user, profile: profile as Profile, admin: createAdminClient() }
}

export async function requireHrApi() {
  const ctx = await requireEmployeeApi()
  if ('error' in ctx) return ctx
  if (!isHrProfile(ctx.profile)) return { error: jsonError(403, 'HR access required') }
  return ctx
}

const daysInYear = (y: number) => ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365)

// Entitlement for a calendar year, pro-rata for people who start mid-year
// (rounded to the nearest half day).
export function proRataEntitlement(defaultDays: number, year: number, startDate: string | null) {
  if (!startDate || Number(startDate.slice(0, 4)) < year) return defaultDays
  if (Number(startDate.slice(0, 4)) > year) return 0
  const remaining = (Date.parse(`${year}-12-31T00:00:00Z`) - Date.parse(startDate + 'T00:00:00Z')) / 86_400_000 + 1
  return Math.round(defaultDays * (remaining / daysInYear(year)) * 2) / 2
}

// Create any missing balance rows (types with a yearly limit) for the year.
export async function ensureBalances(admin: Admin, userIds: string[], year: number) {
  if (!userIds.length) return
  const [{ data: types }, { data: people }, { data: existing }] = await Promise.all([
    admin.from('leave_types').select('id, default_days, prorate').eq('is_active', true).not('default_days', 'is', null),
    admin.from('profiles').select('id, start_date').in('id', userIds),
    admin.from('leave_balances').select('user_id, leave_type_id').eq('year', year).in('user_id', userIds),
  ])
  const have = new Set((existing ?? []).map(b => `${b.user_id}:${b.leave_type_id}`))
  const rows = (people ?? []).flatMap(p => (types ?? [])
    .filter(t => !have.has(`${p.id}:${t.id}`))
    .map(t => ({ user_id: p.id, leave_type_id: t.id, year, entitled_days: t.prorate ? proRataEntitlement(Number(t.default_days), year, p.start_date) : Number(t.default_days) })))
  if (rows.length) {
    await admin.from('leave_balances').upsert(rows, { onConflict: 'user_id,leave_type_id,year', ignoreDuplicates: true })
  }
}

// Public holidays in the employee's country between two dates (inclusive).
// No country set → no holidays (weekends are still excluded).
export async function holidaysBetween(admin: Admin, from: string, to: string, countryCode: string | null | undefined) {
  if (!countryCode) return []
  const { data } = await admin.from('public_holidays').select('date').eq('country_code', countryCode).gte('date', from).lte('date', to)
  return (data ?? []).map(h => h.date as string)
}

// Days still available for a type/year, optionally ignoring one request
// (the one being approved). null = unlimited.
export async function availableDays(admin: Admin, userId: string, type: LeaveType, year: number, excludeRequestId?: string) {
  if (type.default_days == null) return null
  await ensureBalances(admin, [userId], year)
  const [{ data: balance }, { data: requests }] = await Promise.all([
    admin.from('leave_balances').select('*').eq('user_id', userId).eq('leave_type_id', type.id).eq('year', year).maybeSingle(),
    admin.from('leave_requests').select('id, leave_type_id, status, days, start_date')
      .eq('user_id', userId).eq('leave_type_id', type.id).in('status', ['pending', 'approved'])
      .gte('start_date', `${year}-01-01`).lte('start_date', `${year}-12-31`),
  ])
  return summarizeBalance(type, balance, (requests ?? []).filter(r => r.id !== excludeRequestId), year).available
}
