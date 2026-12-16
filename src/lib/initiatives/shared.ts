// Initiatives planning: week maths, labels and limits (server and client).
// Weeks start on Monday. Dates are ISO 'YYYY-MM-DD'.
import type { Profile } from '@/types'

// The owner of a plan, as shown to them, their supervisor and HR.
export type Person = Pick<Profile, 'id' | 'name' | 'email' | 'role' | 'avatar_initials' | 'job_title' | 'department' | 'manager_id' | 'employee_status'>

// Weeks roll over at midnight on Monday in the company's time zone (not UTC),
// so a Monday-morning meeting in Sydney already sees the new week.
export const COMPANY_TIME_ZONE = 'Australia/Sydney'

// Planning → My Initiatives / Review Initiatives
export const MY_INITIATIVES_PATH = '/employee/initiatives'
export const REVIEWS_PATH = '/employee/initiative-reviews'

export const INITIATIVE_LIMITS = { titleMax: 200, descriptionMax: 2000, feedbackMax: 2000 } as const

// An initiative's status, reported by its owner. Open ones carry over to the
// next week when their week ends; 'carried_over' marks an earlier week's copy.
export type InitiativeStatus = 'not_started' | 'in_progress' | 'blocked' | 'done' | 'dropped' | 'carried_over'
export const OPEN_STATUSES: InitiativeStatus[] = ['not_started', 'in_progress', 'blocked']
export const isOpen = (s: string) => (OPEN_STATUSES as string[]).includes(s)

export const STATUS_META: Record<InitiativeStatus, { label: string; bg: string; fg: string }> = {
  not_started:  { label: 'Not started',  bg: '#f3f4f6', fg: '#4b5563' },
  in_progress:  { label: 'In progress',  bg: '#dbeafe', fg: '#1d4ed8' },
  blocked:      { label: 'Blocked',      bg: '#fee2e2', fg: '#b91c1c' },
  done:         { label: 'Done',         bg: '#dcfce7', fg: '#15803d' },
  dropped:      { label: 'Dropped',      bg: '#f3f4f6', fg: '#9ca3af' },
  carried_over: { label: 'Moved on',     bg: '#fef3c7', fg: '#b45309' },   // not done → moved to the following week
}
// Statuses the owner can choose (the rest are set by actions / carry-over).
export const REPORTABLE_STATUSES: InitiativeStatus[] = ['not_started', 'in_progress', 'blocked', 'done']

const toUTC = (iso: string) => new Date(iso + 'T00:00:00Z')
const iso = (d: Date) => d.toISOString().slice(0, 10)

// Today's date in the company time zone.
export function companyToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: COMPANY_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

// Monday of the week containing `date`.
export function weekOf(date: string) {
  const d = toUTC(date)
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return iso(d)
}

export const currentWeek = (now = new Date()) => weekOf(companyToday(now))

// Unfinished initiatives move to next week on Sunday at 11 pm company time
// (still Sunday evening in Manila). Same rule as the database's scheduled
// job, public.initiatives_rollover_week() (migration 030).
export const ROLLOVER_HOUR = 23
export const ROLLOVER_LABEL = 'Sunday at 11 pm'

// The week open initiatives belong in right now: this week, or next week from
// Sunday 11 pm onwards.
export function rolloverWeek(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: COMPANY_TIME_ZONE, weekday: 'short', hour: 'numeric', hourCycle: 'h23' }).formatToParts(now)
  const weekday = parts.find(p => p.type === 'weekday')?.value
  const hour = Number(parts.find(p => p.type === 'hour')?.value)
  const week = currentWeek(now)
  return weekday === 'Sun' && hour >= ROLLOVER_HOUR ? addWeeks(week, 1) : week
}

// The same day one month earlier (clamped: 31 Mar → 28/29 Feb). The completed
// log shows initiatives done on or after this date.
export function monthBefore(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1
  const last = new Date(Date.UTC(py, pm, 0)).getUTCDate()
  return `${py}-${String(pm).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`
}

export function addWeeks(week: string, n: number) {
  const d = toUTC(week)
  d.setUTCDate(d.getUTCDate() + 7 * n)
  return iso(d)
}

export const isWeekStart = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(toUTC(v).getTime()) && iso(toUTC(v)) === v && toUTC(v).getUTCDay() === 1

export const weeksBetween = (from: string, to: string) => Math.round((toUTC(to).getTime() - toUTC(from).getTime()) / (7 * 86_400_000))

// Employees plan and update the current week and the next one; earlier weeks
// are their history (read-only).
export const isEditableWeek = (week: string, current: string) => week === current || week === addWeeks(current, 1)

// "16 – 22 Nov 2026" (or "29 Dec 2026 – 4 Jan 2027")
export function fmtWeek(week: string) {
  const s = toUTC(week), e = toUTC(addWeeks(week, 1)); e.setUTCDate(e.getUTCDate() - 1)
  const f = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-AU', { timeZone: 'UTC', ...o })
  if (s.getUTCFullYear() !== e.getUTCFullYear()) return `${f(s, { day: 'numeric', month: 'short', year: 'numeric' })} – ${f(e, { day: 'numeric', month: 'short', year: 'numeric' })}`
  if (s.getUTCMonth() !== e.getUTCMonth()) return `${f(s, { day: 'numeric', month: 'short' })} – ${f(e, { day: 'numeric', month: 'short', year: 'numeric' })}`
  return `${s.getUTCDate()} – ${f(e, { day: 'numeric', month: 'short', year: 'numeric' })}`
}

// "This week" / "Next week" / "Last week" / "3 weeks ago"
export function relativeWeek(week: string, current: string) {
  const n = weeksBetween(current, week)
  if (n === 0) return 'This week'
  if (n === 1) return 'Next week'
  if (n === -1) return 'Last week'
  return n < 0 ? `${-n} weeks ago` : `In ${n} weeks`
}
