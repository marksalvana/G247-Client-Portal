import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getBoardMetadata, updateItemStatus, updateItemStatusByIndex, createItemUpdate } from '@/lib/monday/client'
import { findColumnByTitle } from '@/lib/monday/helpers'

export const dynamic = 'force-dynamic'

const APPROVAL_LABELS = {
  approve: 'Approved',
  reject:  'Rejected',
}

export async function POST(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await supabase.from('profiles').select('name, role').eq('id', user.id).single()

  const { projectId } = await params
  const body = await req.json().catch(() => ({} as any))
  const action: 'approve' | 'reject' = body?.action
  const comment: string = body?.comment ?? ''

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
  const boardId = company?.monday_board_id
  if (!boardId) return NextResponse.json({ error: 'Company has no Monday board' }, { status: 400 })

  // Resolve the C. Approval Status column id by title.
  const board = await getBoardMetadata(boardId)
  const col = findColumnByTitle(board?.columns ?? [], 'C. Approval Status')
  if (!col) return NextResponse.json({ error: 'C. Approval Status column not found on Monday board' }, { status: 400 })

  const targetLabel = APPROVAL_LABELS[action]
  // Determine label index from the column settings for a robust write.
  const labels: any[] = col.settings?.labels ?? []
  const match = labels.find((l: any) => (l.label ?? '').toLowerCase() === targetLabel.toLowerCase())

  try {
    if (match && typeof match.index === 'number') {
      await updateItemStatusByIndex(boardId, project.monday_item_id, col.id, match.index)
    } else {
      await updateItemStatus(boardId, project.monday_item_id, col.id, targetLabel)
    }

    // Mirror to Supabase immediately so the UI doesn't have to wait for the
    // next sync cycle.
    await supabase.from('projects').update({ c_approval_status: targetLabel }).eq('id', project.id)

    // Post a Monday update that records who acted (always for reject, optional
    // for approve when a comment was passed).
    const author = profile?.name ?? user.email ?? 'G247 Portal'
    if (action === 'reject' || comment.trim().length > 0) {
      const verb = action === 'approve' ? 'approved' : 'rejected'
      const body = comment.trim().length > 0
        ? `🟢 ${author} ${verb} via the G247 Portal:\n\n${comment.trim()}`
        : `🟢 ${author} ${verb} via the G247 Portal.`
      await createItemUpdate(project.monday_item_id, body)
    }

    return NextResponse.json({ ok: true, status: targetLabel })
  } catch (e: any) {
    console.error('[approval] failed', e)
    return NextResponse.json({ error: e.message ?? 'Approval action failed' }, { status: 500 })
  }
}
