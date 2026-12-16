// Leave helpers shared by server and client (dates are ISO 'YYYY-MM-DD').
import type { LeaveBalance, LeaveType } from '@/types'

export type HalfDay = 'none' | 'am' | 'pm'

const toUTC = (iso: string) => new Date(iso + 'T00:00:00Z')
export const isISODate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(toUTC(s).getTime())

// Working days between two dates (inclusive), skipping weekends and public
// holidays. A half day (single-day requests only) counts as 0.5.
export function countLeaveDays(start: string, end: string, halfDay: HalfDay, holidays: Set<string> | string[]) {
  const hol = holidays instanceof Set ? holidays : new Set(holidays)
  if (!isISODate(start) || !isISODate(end) || end < start) return 0
  let days = 0
  for (const d = toUTC(start); d <= toUTC(end); d.setUTCDate(d.getUTCDate() + 1)) {
    const dow = d.getUTCDay()
    if (dow !== 0 && dow !== 6 && !hol.has(d.toISOString().slice(0, 10))) days++
  }
  return halfDay !== 'none' && start === end ? days * 0.5 : days
}

export type BalanceSummary = {
  type: LeaveType
  balance: LeaveBalance | null
  entitled: number       // entitlement + HR adjustment
  used: number           // approved
  pending: number        // awaiting approval (reserved)
  available: number | null  // null = unlimited
}

export function summarizeBalance(type: LeaveType, balance: LeaveBalance | null,
  requests: { leave_type_id: string; status: string; days: number; start_date: string }[], year: number): BalanceSummary {
  const inYear = requests.filter(r => r.leave_type_id === type.id && Number(r.start_date.slice(0, 4)) === year)
  const used = inYear.filter(r => r.status === 'approved').reduce((s, r) => s + Number(r.days), 0)
  const pending = inYear.filter(r => r.status === 'pending').reduce((s, r) => s + Number(r.days), 0)
  const entitled = balance ? Number(balance.entitled_days) + Number(balance.adjustment_days) : (type.default_days ?? 0)
  return { type, balance, entitled, used, pending, available: type.default_days == null ? null : entitled - used - pending }
}

export const fmtDays = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)} day${n === 1 ? '' : 's'}`

export function fmtRange(start: string, end: string, halfDay: HalfDay = 'none') {
  const f = (iso: string, withYear: boolean) => toUTC(iso).toLocaleDateString('en-AU', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) })
  if (start === end) return `${f(start, true)}${halfDay === 'am' ? ' (morning)' : halfDay === 'pm' ? ' (afternoon)' : ''}`
  return `${f(start, false)} – ${f(end, true)}`
}

export const LEAVE_STATUS_STYLES: Record<string, { bg: string; fg: string; label: string }> = {
  pending:   { bg: '#fef3c7', fg: '#b45309', label: 'Pending' },
  approved:  { bg: '#dcfce7', fg: '#15803d', label: 'Approved' },
  rejected:  { bg: '#fee2e2', fg: '#b91c1c', label: 'Rejected' },
  cancelled: { bg: '#f3f4f6', fg: '#6b7280', label: 'Cancelled' },
}
