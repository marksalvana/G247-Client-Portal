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

// Sync a single page of items for one company. Designed to fit inside a
// single Vercel function invocation (60s) regardless of total board size —
// the caller loops this, feeding `cursor` from the previous page until
// null is returned.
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

  // Board columns are carried through from the first page (when cursor is
  // null) and reused across pages via a dedicated lookup — see syncOnePage.
  // For simplicity we refetch the board head each time when cursor is null,
  // and use `next_items_page` for subsequent pages. The `columns` array is
  // only needed when cursor is null; on subsequent pages the parent-item
  // status is looked up against whatever columns came back with the items
  // (Monday includes enough in column_values for our extractors).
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
      // Board not found / no access. Treat as done so the caller stops.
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

  const projectRows = items.map((item: any) => {
    const normalized = normalizeMondayItem(item, columns, companyId)
    const status = normalized.status || 'Not Started'
    // Roll archived Monday items + completed statuses into a single
    // 'archived' bucket so UI queries can skip them with a single filter.
    const rawState = item.state ?? 'active'
    const effectiveState =
      rawState === 'deleted' ? 'deleted'
      : rawState === 'archived' ? 'archived'
      : isCompleted(status) ? 'archived'
      : 'active'
    return {
      company_id:     companyId,
      monday_item_id: item.id,
      monday_state:   effectiveState,
      name:           normalized.name,
      status,
      brand:          normalized.brand || null,
      category:       normalized.category,
      progress:       normalized.progress,
      due_date:       normalized.due_date || null,
      last_synced_at: now,
    }
  })

  const { data: projects, error: projErr } = await supabase
    .from('projects')
    .upsert(projectRows, { onConflict: 'monday_item_id' })
    .select('id, monday_item_id')

  if (projErr) {
    result.errors.push({ company_id: companyId, message: `Projects upsert: ${projErr.message}` })
    return
  }

  result.projects_upserted += projects?.length ?? 0

  // Inline subitem upsert: ITEM_FRAGMENT now carries subitems, so tasks
  // flow through the same page-by-page sync instead of needing a separate
  // sweep. The per-project subitems endpoint still exists as a targeted
  // refresh path.
  const projectIdByMondayId = new Map<string, string>()
  for (const p of projects ?? []) projectIdByMondayId.set(p.monday_item_id, p.id)

  const taskRows: any[] = []
  for (const item of items) {
    const parentId = projectIdByMondayId.get(item.id)
    if (!parentId) continue
    for (const sub of item.subitems ?? []) {
      const n = normalizeMondaySubitem(sub, columns, subColumns)
      const status = n.status || 'Not Started'
      const rawState = sub.state ?? 'active'
      // Only mirror Monday's own state. Completed subitems stay visible
      // so the project detail view can show full task history + progress.
      const effectiveState =
        rawState === 'deleted' ? 'deleted'
        : rawState === 'archived' ? 'archived'
        : 'active'
      taskRows.push({
        project_id:        parentId,
        monday_subitem_id: sub.id,
        monday_state:      effectiveState,
        name:              n.name,
        status,
        due_date:          n.due_date || null,
        last_synced_at:    now,
      })
    }
  }

  if (taskRows.length > 0) {
    const { error: taskErr, count } = await supabase
      .from('tasks')
      .upsert(taskRows, { onConflict: 'monday_subitem_id', count: 'exact' })
    if (taskErr) result.errors.push({ company_id: companyId, message: `Tasks upsert: ${taskErr.message}` })
    else result.tasks_upserted += count ?? taskRows.length
  }
}

// Sync subitems for a single project (Monday item). Called after the main
// items-only sync to backfill tasks without inflating the main response
// payload. Caller is expected to supply projectId from Supabase.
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
    // Only mirror Monday's own state; leave completed subitems visible.
    const effectiveState =
      rawState === 'deleted' ? 'deleted'
      : rawState === 'archived' ? 'archived'
      : 'active'
    return {
      project_id:        projectId,
      monday_subitem_id: sub.id,
      monday_state:      effectiveState,
      name:              n.name,
      status,
      due_date:          n.due_date || null,
      last_synced_at:    now,
    }
  })

  const { error: upErr, count } = await supabase
    .from('tasks')
    .upsert(taskRows, { onConflict: 'monday_subitem_id', count: 'exact' })

  if (upErr) return { project_id: projectId, tasks_upserted: 0, error: upErr.message }

  // Recompute project.progress from the freshly synced subitems so the
  // progress bars stop showing the coarse 0/50/100 fallback from the
  // items-only Phase 1 pass.
  const totalActive = taskRows.filter((t: any) => t.monday_state === 'active').length
  const doneActive  = taskRows.filter((t: any) => t.monday_state === 'archived' || (t.monday_state === 'active' && isCompleted(t.status))).length
  const total = totalActive + doneActive
  const progress = total > 0 ? Math.round((doneActive / total) * 100) : 0
  await supabase.from('projects').update({ progress }).eq('id', projectId)

  return { project_id: projectId, tasks_upserted: count ?? taskRows.length }
}

// Sync a single company by id. Used by the per-company endpoint so each
// company gets its own function budget.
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

  // 1. Bulk upsert all projects, return id + monday_item_id so we can link subitems
  const projectRows = items.map((item: any) => {
    const normalized = normalizeMondayItem(item, columns, companyId)
    const status = normalized.status || 'Not Started'
    const rawState = item.state ?? 'active'
    const effectiveState =
      rawState === 'deleted' ? 'deleted'
      : rawState === 'archived' ? 'archived'
      : isCompleted(status) ? 'archived'
      : 'active'
    return {
      company_id:     companyId,
      monday_item_id: item.id,
      monday_state:   effectiveState,
      name:           normalized.name,
      status,
      brand:          normalized.brand || null,
      category:       normalized.category,
      progress:       normalized.progress,
      due_date:       normalized.due_date || null,
      last_synced_at: now,
    }
  })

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

  // 2. Build all task rows across every item, bulk upsert
  const taskRows: any[] = []
  const seenSubitemIds: string[] = []

  for (const item of items) {
    const parentId = projectIdByMondayId.get(item.id)
    if (!parentId) continue
    for (const sub of item.subitems ?? []) {
      seenSubitemIds.push(sub.id)
      const subNormalized = normalizeMondaySubitem(sub, columns, subColumns)
      const subStatus = subNormalized.status || 'Not Started'
      const rawSubState = sub.state ?? 'active'
      // Only mirror Monday's own state; leave completed subitems visible.
      const effectiveSubState =
        rawSubState === 'deleted' ? 'deleted'
        : rawSubState === 'archived' ? 'archived'
        : 'active'
      taskRows.push({
        project_id:        parentId,
        monday_subitem_id: sub.id,
        monday_state:      effectiveSubState,
        name:              subNormalized.name,
        status:            subStatus,
        due_date:          subNormalized.due_date || null,
        last_synced_at:    now,
      })
    }
  }

  if (taskRows.length > 0) {
    const { error: taskErr, count } = await supabase
      .from('tasks')
      .upsert(taskRows, { onConflict: 'monday_subitem_id', count: 'exact' })

    if (taskErr) {
      stats.errors.push({ company_id: companyId, message: `Tasks bulk upsert: ${taskErr.message}` })
    } else {
      stats.tasks_upserted += count ?? taskRows.length
    }
  }

  // 3. Soft-delete items no longer in Monday (scoped to this company)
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
