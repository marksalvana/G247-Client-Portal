import { requireEmployeeApi } from '@/lib/leave/server'
import { jsonError } from '@/lib/lms/server'
import { readJsonBody } from '@/lib/lms/shared'
import { parseDescription, parseTitle, rollOver } from '@/lib/initiatives/server'
import { currentWeek, isEditableWeek, isWeekStart } from '@/lib/initiatives/shared'

export const dynamic = 'force-dynamic'

const MAX_PER_WEEK = 60

// Add an initiative to your plan for this week or next week.
// Body: { title, description?, week_start }
export async function POST(req: Request) {
  const ctx = await requireEmployeeApi()
  if ('error' in ctx) return ctx.error
  const { admin, user } = ctx
  const body = await readJsonBody(req)
  const week = currentWeek()
  if (!isWeekStart(body.week_start)) return jsonError(400, 'Choose the week (a Monday).')
  if (!isEditableWeek(body.week_start, week)) return jsonError(400, 'Initiatives can only be planned for this week or next week.')
  const title = parseTitle(body.title)
  if (title.error) return title.error
  const description = parseDescription(body.description)
  if (description.error) return description.error

  await rollOver(admin, [user.id])
  const { count } = await admin.from('initiatives').select('id', { count: 'exact', head: true }).eq('owner_id', user.id).eq('week_start', body.week_start)
  if ((count ?? 0) >= MAX_PER_WEEK) return jsonError(409, `A week can have up to ${MAX_PER_WEEK} initiatives.`)

  const { data, error } = await admin.from('initiatives').insert({
    owner_id: user.id, title: title.title, description: description.description,
    week_start: body.week_start, origin_week: body.week_start, status: 'not_started',
  }).select().single()
  if (error) return jsonError(400, error.message)
  return Response.json({ initiative: data })
}
