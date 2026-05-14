import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  updateMultipleColumnValues,
  getSubitemBoardId,
  getBoardMetadata,
  createItemUpdate,
} from '@/lib/monday/client'
import { findColumnByTitle, isCompleted } from '@/lib/monday/helpers'

export const dynamic = 'force-dynamic'

const APPROVAL_LABELS = {
  approve: 'Approved',
  reject:  'Rejected',
}

export async function POST(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await supabase
    .from('profiles')
    .select('name, role')
    .eq('id', user.id)
    .single()

  const { projectId } = await params
  const body = await req.json().catch(() => ({} as any))
  const action: 'approve' | 'reject' = body?.action
  const comment: string = (body?.comment ?? '').toString()
  const subitemMondayId: string | null = body?.subitemId ? String(body.subitemId) : null

  if (action !== 'approve' && action !== 'reject') {
    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  }

  // RLS-gated lookup of the project + its company's board id.
  const { data: project, error } = await supabase
    .from('projects')
    .select('id, company_id, monday_item_id')
    .eq('id', projectId)
    .single()
  if (error || !project) return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  if (!project.monday_item_id) return NextResponse.json({ error: 'No Monday item linked' }, { status: 400 })

  const { data: company } = await supabase
    .from('companies')
    .select('monday_board_id')
    .eq('id', project.company_id)
    .single()
  const parentBoardId = company?.monday_board_id
  if (!parentBoardId) return NextResponse.json({ error: 'Company has no Monday board' }, { status: 400 })

  // Resolve the active "Current Stage" subitem. The client should pass it
  // (it's the one currently displayed), but fall back to first-active if
  // missing.
  let targetSubitemMondayId = subitemMondayId
  if (!targetSubitemMondayId) {
    const { data: tasks } = await supabase
      .from('tasks')
      .select('monday_subitem_id, status, sort_order, created_at, monday_state')
      .eq('project_id', project.id)
      .eq('monday_state', 'active')
      .order('sort_order', { ascending: true, nullsFirst: false })
    const open = (tasks ?? []).filter(t => !isCompleted(t?.status ?? ''))
    targetSubitemMondayId = open[0]?.monday_subitem_id ?? null
  }
  if (!targetSubitemMondayId) {
    return NextResponse.json({ error: 'No active stage to act on' }, { status: 400 })
  }

  // Verify the subitem actually belongs to this project (defence-in-depth).
  const { data: subitemRow } = await supabase
    .from('tasks')
    .select('id, monday_subitem_id')
    .eq('project_id', project.id)
    .eq('monday_subitem_id', targetSubitemMondayId)
    .maybeSingle()
  if (!subitemRow) {
    return NextResponse.json({ error: 'Subitem does not belong to this project' }, { status: 403 })
  }

  // Resolve the subitem board id from the parent board's subtasks column.
  const subitemBoardId = await getSubitemBoardId(parentBoardId)
  if (!subitemBoardId) {
    return NextResponse.json({ error: 'Could not resolve subitem board for this company' }, { status: 500 })
  }

  // Resolve the C. Approval Status column id on the subitem board (title
  // lookup so the column id can vary across boards if needed).
  const subBoard = await getBoardMetadata(subitemBoardId)
  const approvalStatusCol = findColumnByTitle(subBoard?.columns ?? [], 'C. Approval Status')
  if (!approvalStatusCol) {
    return NextResponse.json({ error: 'C. Approval Status column not found on subitem board' }, { status: 500 })
  }
  const feedbackCol  = findColumnByTitle(subBoard?.columns ?? [], 'C. Approval Feedback')
  const approverCol  = findColumnByTitle(subBoard?.columns ?? [], 'C. Approver')
  const updateDateCol = findColumnByTitle(subBoard?.columns ?? [], 'C. Approval update')

  const approver = (profile?.name ?? user.email ?? 'G247 Portal').toString()
  const today    = new Date().toISOString().slice(0, 10) // YYYY-MM-DD in UTC
  const targetLabel = APPROVAL_LABELS[action]

  // Build the multi-column payload. Monday's change_multiple_column_values
  // takes column-typed values:
  //   status → { label: "Approved" }
  //   text   → "..."
  //   date   → { date: "YYYY-MM-DD" }
  const columnValues: Record<string, unknown> = {
    [approvalStatusCol.id]: { label: targetLabel },
  }
  if (feedbackCol)   columnValues[feedbackCol.id]   = comment.trim() // empty string clears it
  if (approverCol)   columnValues[approverCol.id]   = approver
  if (updateDateCol) columnValues[updateDateCol.id] = { date: today }

  try {
    await updateMultipleColumnValues(subitemBoardId, targetSubitemMondayId, columnValues)

    // Mirror to Supabase tasks immediately so the UI doesn't have to wait
    // for the next sync cycle.
    await supabase.from('tasks').update({
      c_approval_status:   targetLabel,
      c_approval_feedback: comment.trim() || null,
      c_approver:          approver,
      c_approval_update:   today,
    }).eq('id', subitemRow.id)

    // Also bubble up to the parent project's c_approval_status so list
    // views (where we filter by isPendingApproval) stay correct without a
    // full re-sync. Best-effort — ignore failure.
    await supabase.from('projects')
      .update({ c_approval_status: targetLabel })
      .eq('id', project.id)
      .then(() => {}, () => {})

    // Post a Monday update on the PARENT item recording who acted + any
    // comment. This shows up in the project's discussion feed.
    const verb = action === 'approve' ? 'approved' : 'rejected'
    const noteBody = comment.trim().length > 0
      ? `🟢 ${approver} ${verb} via the G247 Portal:\n\n${comment.trim()}`
      : `🟢 ${approver} ${verb} via the G247 Portal.`
    try { await createItemUpdate(project.monday_item_id, noteBody) } catch { /* non-fatal */ }

    return NextResponse.json({ ok: true, status: targetLabel })
  } catch (e: any) {
    console.error('[approval] failed', e)
    return NextResponse.json({ error: e.message ?? 'Approval action failed' }, { status: 500 })
  }
}
