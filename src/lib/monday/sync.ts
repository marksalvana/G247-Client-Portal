import { createClient } from '@supabase/supabase-js'
import { getBoardWithItems } from './client'
import { normalizeMondayItem, normalizeMondaySubitem } from './helpers'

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
  const board = await getBoardWithItems(mondayBoardId)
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
    return {
      company_id:     companyId,
      monday_item_id: item.id,
      monday_state:   item.state ?? 'active',
      name:           normalized.name,
      status:         normalized.status || 'Not Started',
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
      const subNormalized = normalizeMondaySubitem(sub, columns)
      taskRows.push({
        project_id:        parentId,
        monday_subitem_id: sub.id,
        monday_state:      sub.state ?? 'active',
        name:              subNormalized.name,
        status:            subNormalized.status || 'Not Started',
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
