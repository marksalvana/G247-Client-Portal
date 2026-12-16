import { requireEmployeeApi } from '@/lib/leave/server'
import { jsonError } from '@/lib/lms/server'
import { readJsonBody } from '@/lib/lms/shared'
import { loadInitiative, parseDescription, parseTitle, rollOver } from '@/lib/initiatives/server'
import { currentWeek, isEditableWeek, isOpen, isWeekStart } from '@/lib/initiatives/shared'
import type { Initiative } from '@/types'

export const dynamic = 'force-dynamic'

const SETTABLE = ['not_started', 'in_progress', 'blocked', 'done', 'dropped']

type Ctx = Extract<Awaited<ReturnType<typeof requireEmployeeApi>>, { admin: unknown }>
type Editable = { error: Response } | { error?: undefined; ctx: Ctx; item: Initiative; week: string }

// Load one of the caller's initiatives that can still change: in this week or
// next week, and not an old (carried-over) copy. Carries over stale ones
// first, so a page left open across the week boundary can't change history.
async function editable(id: string): Promise<Editable> {
  const ctx = await requireEmployeeApi()
  if (ctx.error || !('admin' in ctx)) return { error: ctx.error ?? jsonError(401, 'Unauthorized') }
  const { admin, user } = ctx
  const week = currentWeek()
  await rollOver(admin, [user.id])
  const item = await loadInitiative(admin, id)
  if (!item || item.owner_id !== user.id) return { error: jsonError(404, 'Initiative not found') }
  if (item.status === 'carried_over' || !isEditableWeek(item.week_start, week)) {
    return { error: jsonError(409, 'That week is over, so its initiatives can’t change. Unfinished ones were carried over to this week — refresh to see them.') }
  }
  return { ctx, item, week }
}

// Update an initiative: { title?, description?, status?, week_start? (this or next week) }
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const r = await editable((await params).id)
  if (r.error) return r.error
  const { ctx: { admin }, item, week } = r
  const body = await readJsonBody(req)
  const f: Partial<Initiative> = {}

  if ('title' in body) {
    const t = parseTitle(body.title)
    if (t.error) return t.error
    f.title = t.title
  }
  if ('description' in body) {
    const d = parseDescription(body.description)
    if (d.error) return d.error
    f.description = d.description
  }
  if ('status' in body) {
    if (!SETTABLE.includes(body.status as string)) return jsonError(400, 'Choose a valid status.')
    f.status = body.status as Initiative['status']
    f.done_at = f.status === 'done' ? (item.status === 'done' ? item.done_at : new Date().toISOString()) : null
  }
  if ('week_start' in body && body.week_start !== item.week_start) {
    if (!isWeekStart(body.week_start) || !isEditableWeek(body.week_start, week)) return jsonError(400, 'Initiatives can only be moved between this week and next week.')
    if (!isOpen(f.status ?? item.status)) return jsonError(400, 'Only open initiatives can be moved to another week.')
    f.week_start = body.week_start
    // One planned for next week and brought forward now starts this week.
    if (item.carry_count === 0 || body.week_start < item.origin_week) f.origin_week = body.week_start
  }
  if (!Object.keys(f).length) return Response.json({ initiative: item })
  const { data, error } = await admin.from('initiatives').update(f).eq('id', item.id).select().single()
  if (error) return jsonError(400, error.message)
  return Response.json({ initiative: data })
}

// Delete an initiative added by mistake. Carried-over ones have history, so
// they're dropped instead (status 'dropped').
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const r = await editable((await params).id)
  if (r.error) return r.error
  const { ctx: { admin }, item } = r
  if (item.carry_count > 0) return jsonError(409, 'This initiative was carried over from an earlier week — drop it instead, so your history shows what happened to it.')
  const { error } = await admin.from('initiatives').delete().eq('id', item.id)
  if (error) return jsonError(400, error.message)
  return Response.json({ ok: true })
}
