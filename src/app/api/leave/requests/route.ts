import { requireEmployeeApi, holidaysBetween, availableDays } from '@/lib/leave/server'
import { countLeaveDays, fmtDays, isISODate, type HalfDay } from '@/lib/leave/shared'
import { jsonError } from '@/lib/lms/server'
import { readJsonBody, todayISO, addDays } from '@/lib/lms/shared'

export const dynamic = 'force-dynamic'

// File a leave request. Days are (re)computed server-side from working days.
export async function POST(req: Request) {
  const ctx = await requireEmployeeApi()
  if ('error' in ctx) return ctx.error
  const { admin, user, profile } = ctx
  const body = await readJsonBody(req)
  const start = body.start_date, end = body.end_date
  const halfDay: HalfDay = body.half_day === 'am' || body.half_day === 'pm' ? body.half_day : 'none'
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 1000) : ''

  if (!isISODate(start) || !isISODate(end)) return jsonError(400, 'Choose a start and end date.')
  if (end < start) return jsonError(400, 'The end date must be on or after the start date.')
  if (start.slice(0, 4) !== end.slice(0, 4)) return jsonError(400, 'Leave can’t span two calendar years — split it into two requests.')
  if (halfDay !== 'none' && start !== end) return jsonError(400, 'Half days are only available for single-day leave.')
  const today = todayISO()
  if (start < addDays(today, -90)) return jsonError(400, 'Leave can only be back-dated up to 90 days.')
  if (start > addDays(today, 365)) return jsonError(400, 'Leave can be booked up to 12 months ahead.')

  const { data: type } = await admin.from('leave_types').select('*').eq('id', String(body.leave_type_id ?? '')).eq('is_active', true).maybeSingle()
  if (!type) return jsonError(400, 'Choose a leave type.')

  const days = countLeaveDays(start, end, halfDay, await holidaysBetween(admin, start, end, profile.country_code))
  if (days <= 0) return jsonError(400, 'The selected dates are weekends or public holidays — no leave is needed.')

  const { data: overlaps } = await admin.from('leave_requests').select('id, start_date, end_date')
    .eq('user_id', user.id).in('status', ['pending', 'approved']).lte('start_date', end).gte('end_date', start)
  if (overlaps?.length) return jsonError(409, 'You already have leave booked or pending on some of these dates.')

  const available = await availableDays(admin, user.id, type, Number(start.slice(0, 4)))
  if (available != null && days > available) {
    return jsonError(409, `Not enough ${type.name.toLowerCase()}: this request is ${fmtDays(days)} but you have ${fmtDays(Math.max(0, available))} available.`)
  }

  const { data, error } = await admin.from('leave_requests')
    .insert({ user_id: user.id, leave_type_id: type.id, start_date: start, end_date: end, half_day: halfDay, days, reason })
    .select().single()
  if (error) return jsonError(400, error.message)
  return Response.json({ request: data })
}
