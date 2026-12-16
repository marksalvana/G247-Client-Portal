import { requireHrApi } from '@/lib/leave/server'
import { jsonError } from '@/lib/lms/server'
import { readJsonBody } from '@/lib/lms/shared'

export const dynamic = 'force-dynamic'

// HR adjusts an employee's leave credits. Body: { entitled_days?, adjustment_days?, adjustment_note? }
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHrApi()
  if ('error' in ctx) return ctx.error
  const { admin, user } = ctx
  const { id } = await params
  const body = await readJsonBody(req)
  const num = (v: unknown) => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '') ? Number(v) : undefined)
  const entitled = num(body.entitled_days), adjustment = num(body.adjustment_days)
  const update: Record<string, unknown> = { updated_by: user.id, updated_at: new Date().toISOString() }
  if (entitled !== undefined) {
    if (!Number.isFinite(entitled) || entitled < 0 || entitled > 365 || (entitled * 2) % 1 !== 0) return jsonError(400, 'Entitlement must be 0–365 in half-day steps.')
    update.entitled_days = entitled
  }
  if (adjustment !== undefined) {
    if (!Number.isFinite(adjustment) || Math.abs(adjustment) > 365 || (adjustment * 2) % 1 !== 0) return jsonError(400, 'Adjustment must be in half-day steps.')
    update.adjustment_days = adjustment
  }
  if (typeof body.adjustment_note === 'string') update.adjustment_note = body.adjustment_note.trim().slice(0, 500) || null
  const { data, error } = await admin.from('leave_balances').update(update).eq('id', id).select().maybeSingle()
  if (error) return jsonError(400, error.message)
  if (!data) return jsonError(404, 'Balance not found')
  return Response.json({ balance: data })
}
