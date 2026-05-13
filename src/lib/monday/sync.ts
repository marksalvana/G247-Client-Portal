import { createClient } from '@supabase/supabase-js'
import { getBoardWithItems, getBoardFirstPage, getBoardItemsPage, getBoardMetadata, getItemSubitems, getSubitemBoardColumns } from './client'
import { normalizeMondayItem, normalizeMondaySubitem, isCompleted } from './helpers'

function adminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

type BoardReport = {
  company_id: string
  board_id: string
  board_found: boolean
  items_seen: number
  subitems_seen: number
}

type SyncStats = {
  companies_linked: number
  companies_synced: number
  projects_upserted: number
  tasks_upserted: number
  errors: { company_id: string; message: string }[]
  boards: BoardReport[]
}

// ── Row builders (shared by paged + legacy sync) ───────────────────────────

function buildProjectRow(item: any, columns: any[], subColumns: any[], companyId: string, now: string) {
  const normalized = normalizeMondayItem(item, columns, companyId, subColumns)
  const status = normalized.status || 'Not Started'
  const rawState = item.state ?? 'active'
  const effectiveState =
    rawState === 'deleted'  ? 'deleted'
    : rawState === 'archived' ? 'archived'
    : isCompleted(status)     ? 'archived'
    : 'active'
  return {
    company_id:              companyId,
    monday_item_id:          item.id,
    monday_state:            effectiveState,
    name:                    normalized.name,
    status,
    stage:                   normalized.stage,
    fast_track:              normalized.fast_track,
    business_unit:           normalized.business_unit,
    brand:                   normalized.brand,
    project_template:        normalized.project_template,
    category:                normalized.category,
    p_kick_off:              normalized.p_kick_off,
    next_c_review_date:      normalized.next_c_review_date,
    est_end_date:            normalized.est_end_date,
    current_stage_eta:       normalized.current_stage_eta,
    current_stage:           normalized.current_stage,
    est_hours_to_complete:   normalized.est_hours_to_complete,
    project_email:           normalized.project_email,
    fc_end_month_a:          normalized.fc_end_month_a,
    fc_end_month_b:          normalized.fc_end_month_b,
    act_mtd_hrs:             normalized.act_mtd_hrs,
    fc_to_come_hrs:          normalized.fc_to_come_hrs,
    run_rate_forecast:       normalized.run_rate_forecast,
    c_approval_status:       normalized.c_approval_status,
    c_approval_files:        normalized.c_approval_files,
    client_submission_files: normalized.client_submission_files,
    q_files:                 normalized.q_files,
    contact_name:            normalized.contact_name,
    progress:                normalized.progress,
    client_email:            normalized.client_email,
    sla_met:                 normalized.sla_met,
    client_v0_review_start:  normalized.client_v0_review_start,
    client_v0_review_end:    normalized.client_v0_review_end,
    client_v0_approval_wd:   normalized.client_v0_approval_wd,
    fc_end_month_f:          normalized.fc_end_month_f,
    act_mtd_f:               normalized.act_mtd_f,
    act_hrs_f:               normalized.act_hrs_f,
    version_number:          normalized.version_number,
    version_cat:             normalized.version_cat,
    act_hours_td:            normalized.act_hours_td,
    last_synced_at:          now,
  }
}

function buildTaskRows(
  items: any[],
  parentColumns: any[],
  subColumns: any[],
  projectIdByMondayId: Map<string, string>,
  now: string,
) {
  const taskRows: any[] = []
  const seenSubitemIds: string[] = []
  for (const item of items) {
    const parentId = projectIdByMondayId.get(item.id)
    if (!parentId) continue
    for (const sub of item.subitems ?? []) {
      seenSubitemIds.push(sub.id)
      const n = normalizeMondaySubitem(sub, parentColumns, subColumns)
      const status = n.status || 'Not Started'
      const rawState = sub.state ?? 'active'
      const effectiveState =
        rawState === 'deleted'  ? 'deleted'
        : rawState === 'archived' ? 'archived'
        : 'active'
      taskRows.push({
        project_id:           parentId,
        monday_subitem_id:    sub.id,
        monday_state:         effectiveState,
        name:                 n.name,
        status,
        role:                 n.role,
        task_owner:           n.task_owner,
        turnaround_start:     n.turnaround_start,
        turnaround_end:       n.turnaround_end,
        c_approval_files:     n.c_approval_files,
        c_approval_feedback:  n.c_approval_feedback,
        c_amend_files:        n.c_amend_files,
        c_approval_status:    n.c_approval_status,
        c_approval_update:    n.c_approval_update,
        c_approver:           n.c_approver,
        last_synced_at:       now,
      })
    }
  }
  return { taskRows, seenSubitemIds }
}

// ── syncAllBoards (kept for backwards compat / local invocation) ───────────

export async function syncAllBoards(): Promise<SyncStats> {
  const supabase = adminClient()
  const stats: SyncStats = { companies_linked: 0, companies_synced: 0, projects_upserted: 0, tasks_upserted: 0, errors: [], boards: [] }

  const { data: companies, error } = await supabase
    .from('companies')
    .select('id, monday_board_id')
    .not('monday_board_id', 'is', null)

  if (error) throw new Error(`Failed to load companies: ${error.message}`)

  stats.companies_linked = companies?.length ?? 0

  await Promise.all((companies ?? []).map(async (company) => {
    try {
      await syncOneCompany(supabase, company.id, company.monday_board_id!, stats)
      stats.companies_synced += 1
    } catch (e: any) {
      stats.errors.push({ company_id: company.id, message: e.message ?? String(e) })
    }
  }))

  return stats
}

// ── Paged sync (browser-driven) ────────────────────────────────────────────

export type PageResult = {
  company_id: string
  board_id: string
  board_found: boolean
  items_processed: number
  subitems_processed: number
  projects_upserted: number
  tasks_upserted: number
  cursor: string | null
  done: boolean
  errors: { company_id: string; message: string }[]
}

export async function syncCompanyPage(companyId: string, cursor: string | null): Promise<PageResult> {
  const supabase = adminClient()
  const result: PageResult = {
    company_id: companyId,
    board_id: '',
    board_found: false,
    items_processed: 0,
    subitems_processed: 0,
    projects_upserted: 0,
    tasks_upserted: 0,
    cursor: null,
    done: false,
    errors: [],
  }

  const { data: company, error } = await supabase
    .from('companies')
    .select('id, monday_board_id')
    .eq('id', companyId)
    .single()
  if (error) throw new Error(`Company lookup failed: ${error.message}`)
  if (!company?.monday_board_id) throw new Error('Company has no Monday board linked')

  result.board_id = company.monday_board_id

  let columns: any[] = []
  let subColumns: any[] = []
  let items: any[] = []
  let nextCursor: string | null = null

  if (!cursor) {
    const [board, subCols] = await Promise.all([
      getBoardFirstPage(company.monday_board_id, 50),
      getSubitemBoardColumns(company.monday_board_id).catch(() => []),
    ])
    if (!board) {
      result.done = true
      return result
    }
    result.board_found = true
    columns = board.columns ?? []
    subColumns = subCols
    items = board.items_page?.items ?? []
    nextCursor = board.items_page?.cursor ?? null
  } else {
    result.board_found = true
    const [page, meta, subCols] = await Promise.all([
      getBoardItemsPage(cursor, 50),
      getBoardMetadata(company.monday_board_id),
      getSubitemBoardColumns(company.monday_board_id).catch(() => []),
    ])
    items = page?.items ?? []
    nextCursor = page?.cursor ?? null
    columns = meta?.columns ?? []
    subColumns = subCols
  }

  result.items_processed = items.length
  result.subitems_processed = items.reduce((n: number, it: any) => n + (it.subitems?.length ?? 0), 0)

  if (items.length > 0) {
    await upsertPage(supabase, companyId, columns, subColumns, items, result)
  }

  result.cursor = nextCursor
  result.done = !nextCursor
  return result
}

async function upsertPage(
  supabase: ReturnType<typeof adminClient>,
  companyId: string,
  columns: any[],
  subColumns: any[],
  items: any[],
  result: PageResult,
) {
  const now = new Date().toISOString()

  const projectRows = items.map(it => buildProjectRow(it, columns, subColumns, companyId, now))

  const { data: projects, error: projErr } = await supabase
    .from('projects')
    .upsert(projectRows, { onConflict: 'monday_item_id' })
    .select('id, monday_item_id')

  if (projErr) {
    result.errors.push({ company_id: companyId, message: `Projects upsert: ${projErr.message}` })
    return
  }

  result.projects_upserted += projects?.length ?? 0

  const projectIdByMondayId = new Map<string, string>()
  for (const p of projects ?? []) projectIdByMondayId.set(p.monday_item_id, p.id)

  const { taskRows } = buildTaskRows(items, columns, subColumns, projectIdByMondayId, now)
  if (taskRows.length > 0) {
    const { error: taskErr, count } = await supabase
      .from('tasks')
      .upsert(taskRows, { onConflict: 'monday_subitem_id', count: 'exact' })
    if (taskErr) result.errors.push({ company_id: companyId, message: `Tasks upsert: ${taskErr.message}` })
    else result.tasks_upserted += count ?? taskRows.length
  }
}

// ── Per-project subitem refresh (targeted) ─────────────────────────────────

export async function syncItemSubitems(projectId: string): Promise<{ project_id: string; tasks_upserted: number; error?: string }> {
  const supabase = adminClient()

  const { data: project, error: lookupErr } = await supabase
    .from('projects')
    .select('id, company_id, monday_item_id')
    .eq('id', projectId)
    .single()

  if (lookupErr || !project) return { project_id: projectId, tasks_upserted: 0, error: lookupErr?.message ?? 'Project not found' }
  if (!project.monday_item_id) return { project_id: projectId, tasks_upserted: 0, error: 'No Monday item linked' }

  const { data: company } = await supabase
    .from('companies')
    .select('monday_board_id')
    .eq('id', project.company_id)
    .single()
  const boardId = company?.monday_board_id

  const [subitems, parentMeta, subCols] = await Promise.all([
    getItemSubitems(project.monday_item_id),
    boardId ? getBoardMetadata(boardId) : Promise.resolve(null),
    boardId ? getSubitemBoardColumns(boardId).catch(() => []) : Promise.resolve([] as any[]),
  ])

  console.log('[subitem sync]', { projectId, mondayItemId: project.monday_item_id, subitemCount: subitems.length })

  if (subitems.length === 0) return { project_id: projectId, tasks_upserted: 0 }

  const columns = parentMeta?.columns ?? []
  const now = new Date().toISOString()
  const taskRows = subitems.map((sub: any) => {
    const n = normalizeMondaySubitem(sub, columns, subCols)
    const status = n.status || 'Not Started'
    const rawState = sub.state ?? 'active'
    const effectiveState =
      rawState === 'deleted'  ? 'deleted'
      : rawState === 'archived' ? 'archived'
      : 'active'
    return {
      project_id:        projectId,
      monday_subitem_id: sub.id,
      monday_state:      effectiveState,
      name:              n.name,
      status,
      last_synced_at:    now,
    }
  })

  const { error: upErr, count } = await supabase
    .from('tasks')
    .upsert(taskRows, { onConflict: 'monday_subitem_id', count: 'exact' })

  if (upErr) return { project_id: projectId, tasks_upserted: 0, error: upErr.message }

  // Recompute project.progress from the freshly synced subitems.
  const visible = taskRows.filter((t: any) => t.monday_state !== 'deleted')
  const total = visible.length
  const done = visible.filter((t: any) => isCompleted(t.status)).length
  const progress = total > 0 ? Math.round((done / total) * 100) : 0
  await supabase.from('projects').update({ progress }).eq('id', projectId)

  return { project_id: projectId, tasks_upserted: count ?? taskRows.length }
}

// ── Single-company sync (used by cron path + manual fan-out) ───────────────

export async function syncCompanyById(companyId: string): Promise<SyncStats> {
  const supabase = adminClient()
  const stats: SyncStats = { companies_linked: 0, companies_synced: 0, projects_upserted: 0, tasks_upserted: 0, errors: [], boards: [] }

  const { data: company, error } = await supabase
    .from('companies')
    .select('id, monday_board_id')
    .eq('id', companyId)
    .single()

  if (error) throw new Error(`Company lookup failed: ${error.message}`)
  if (!company?.monday_board_id) throw new Error('Company has no Monday board linked')

  stats.companies_linked = 1

  try {
    await syncOneCompany(supabase, company.id, company.monday_board_id, stats)
    stats.companies_synced = 1
  } catch (e: any) {
    stats.errors.push({ company_id: company.id, message: e.message ?? String(e) })
  }
  return stats
}

async function syncOneCompany(
  supabase: ReturnType<typeof adminClient>,
  companyId: string,
  mondayBoardId: string,
  stats: SyncStats,
) {
  const [board, subColumns] = await Promise.all([
    getBoardWithItems(mondayBoardId),
    getSubitemBoardColumns(mondayBoardId).catch(() => []),
  ])
  const columns = board?.columns ?? []
  const items = board?.items_page?.items ?? []

  const subitemCount = items.reduce((n: number, it: any) => n + (it.subitems?.length ?? 0), 0)

  stats.boards.push({
    company_id: companyId,
    board_id: mondayBoardId,
    board_found: !!board,
    items_seen: items.length,
    subitems_seen: subitemCount,
  })

  if (!board || items.length === 0) return

  const now = new Date().toISOString()

  const projectRows = items.map((it: any) => buildProjectRow(it, columns, subColumns, companyId, now))

  const { data: projects, error: projErr } = await supabase
    .from('projects')
    .upsert(projectRows, { onConflict: 'monday_item_id' })
    .select('id, monday_item_id')

  if (projErr) {
    stats.errors.push({ company_id: companyId, message: `Projects bulk upsert: ${projErr.message}` })
    return
  }

  stats.projects_upserted += projects?.length ?? 0
  const projectIdByMondayId = new Map<string, string>()
  for (const p of projects ?? []) projectIdByMondayId.set(p.monday_item_id, p.id)

  const { taskRows, seenSubitemIds } = buildTaskRows(items, columns, subColumns, projectIdByMondayId, now)

  if (taskRows.length > 0) {
    const { error: taskErr, count } = await supabase
      .from('tasks')
      .upsert(taskRows, { onConflict: 'monday_subitem_id', count: 'exact' })

    if (taskErr) stats.errors.push({ company_id: companyId, message: `Tasks bulk upsert: ${taskErr.message}` })
    else stats.tasks_upserted += count ?? taskRows.length
  }

  // Soft-delete items / subitems no longer in Monday.
  const seenItemIds = items.map((i: any) => i.id)
  await supabase
    .from('projects')
    .update({ monday_state: 'deleted' })
    .eq('company_id', companyId)
    .not('monday_item_id', 'is', null)
    .not('monday_item_id', 'in', `(${seenItemIds.map((id: string) => `"${id}"`).join(',')})`)

  if (seenSubitemIds.length > 0) {
    const projectIds = [...projectIdByMondayId.values()]
    await supabase
      .from('tasks')
      .update({ monday_state: 'deleted' })
      .in('project_id', projectIds)
      .not('monday_subitem_id', 'is', null)
      .not('monday_subitem_id', 'in', `(${seenSubitemIds.map(id => `"${id}"`).join(',')})`)
  }
}
