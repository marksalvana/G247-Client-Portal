// LMS helpers shared by server and client components.
import type { CourseAssignment } from '@/types'

export const todayISO = () => new Date().toISOString().slice(0, 10)

export function addDays(isoDate: string, days: number) {
  const d = new Date(isoDate + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function daysBetween(fromISO: string, toISO: string) {
  return Math.round((Date.parse(toISO + 'T00:00:00Z') - Date.parse(fromISO + 'T00:00:00Z')) / 86_400_000)
}

export const isOverdue = (a: Pick<CourseAssignment, 'status' | 'due_date'>) =>
  a.status !== 'completed' && !!a.due_date && a.due_date < todayISO()

export type DisplayStatus = 'Completed' | 'In progress' | 'Not started' | 'Overdue'

export function displayStatus(a: Pick<CourseAssignment, 'status' | 'due_date'>): DisplayStatus {
  if (a.status === 'completed') return 'Completed'
  if (isOverdue(a)) return 'Overdue'
  return a.status === 'in_progress' ? 'In progress' : 'Not started'
}

export const STATUS_STYLES: Record<DisplayStatus, { bg: string; fg: string }> = {
  'Completed':   { bg: '#dcfce7', fg: '#15803d' },
  'In progress': { bg: '#dbeafe', fg: '#1d4ed8' },
  'Not started': { bg: '#f3f4f6', fg: '#6b7280' },
  'Overdue':     { bg: '#fee2e2', fg: '#b91c1c' },
}

// "Due in 3 days" / "Due today" / "Overdue by 2 days" / "Completed 12 Mar"
export function dueLabel(a: Pick<CourseAssignment, 'status' | 'due_date' | 'completed_at'>) {
  if (a.status === 'completed') return a.completed_at ? `Completed ${fmtShort(a.completed_at)}` : 'Completed'
  if (!a.due_date) return 'No due date'
  const diff = daysBetween(todayISO(), a.due_date)
  if (diff === 0) return 'Due today'
  if (diff > 0) return `Due in ${diff} day${diff === 1 ? '' : 's'}`
  return `Overdue by ${-diff} day${diff === -1 ? '' : 's'}`
}

export function fmtShort(iso: string | null | undefined) {
  if (!iso) return '—'
  return new Date(iso.length === 10 ? iso + 'T00:00:00' : iso).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })
}

export const minutesLabel = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m} min`)

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e))

// Parse a JSON request body into a plain object (empty object when invalid).
export async function readJsonBody(req: Request): Promise<Record<string, unknown>> {
  const body: unknown = await req.json().catch(() => null)
  return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {}
}
