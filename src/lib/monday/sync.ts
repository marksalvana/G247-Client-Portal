import { createClient } from '@supabase/supabase-js'
import { getBoardWithItems } from './client'
import { normalizeMondayItem } from './helpers'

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

async function syncOneCompany(
  supabase: ReturnType<typeof adminClient>,
  companyId: string,
  mondayBoardId: string,
  stats: SyncStats,
) {
  const board = await getBoardWithItems(mondayBoardId)
  const columns = board?.columns ?? []
  const items = board?.items_page?.items ?? []

  const seenItemIds: string[] = []
  const seenSubitemIds: string[] = []
  const subitemCount = items.reduce((n: number, it: any) => n + (it.subitems?.length ?? 0), 0)

  stats.boards.push({
    company_id: companyId,
    board_id: mondayBoardId,
    board_found: !!board,
    items_seen: items.length,
    subitems_seen: subitemCount,
  })

  if (!board) return

  for (const item of items) {
    const normalized = normalizeMondayItem(item, columns, companyId)
    seenItemIds.push(item.id)

    const { data: project, error: projErr } = await supabase
      .from('projects')
      .upsert({
        company_id:     companyId,
        monday_item_id: item.id,
        monday_state:   item.state ?? 'active',
        name:           normalized.name,
        status:         normalized.status || 'Not Started',
        category:       normalized.category,
        progress:       normalized.progress,
        due_date:       normalized.due_date || null,
        last_synced_at: new Date().toISOString(),
      }, { onConflict: 'monday_item_id' })
      .select('id')
      .single()

    if (projErr || !project) {
      stats.errors.push({ company_id: companyId, message: `Item ${item.id}: ${projErr?.message ?? 'upsert failed'}` })
      continue
    }
    stats.projects_upserted += 1

    for (const sub of item.subitems ?? []) {
      seenSubitemIds.push(sub.id)
      const subNormalized = normalizeMondayItem(sub, columns, companyId)

      const { error: taskErr } = await supabase
        .from('tasks')
        .upsert({
          project_id:        project.id,
          monday_subitem_id: sub.id,
          monday_state:      sub.state ?? 'active',
          name:              subNormalized.name,
          status:            subNormalized.status || 'Not Started',
          due_date:          subNormalized.due_date || null,
          last_synced_at:    new Date().toISOString(),
        }, { onConflict: 'monday_subitem_id' })

      if (taskErr) {
        stats.errors.push({ company_id: companyId, message: `Subitem ${sub.id}: ${taskErr.message}` })
      } else {
        stats.tasks_upserted += 1
      }
    }
  }

  // Mark projects no longer in Monday as deleted (scoped to this company)
  if (seenItemIds.length > 0) {
    await supabase
      .from('projects')
      .update({ monday_state: 'deleted' })
      .eq('company_id', companyId)
      .not('monday_item_id', 'is', null)
      .not('monday_item_id', 'in', `(${seenItemIds.map(id => `"${id}"`).join(',')})`)
  }

  // Mark subitem-tasks for this company's projects as deleted when no longer in Monday
  if (seenSubitemIds.length > 0) {
    const { data: companyProjects } = await supabase
      .from('projects').select('id').eq('company_id', companyId)
    const projectIds = (companyProjects ?? []).map((p: any) => p.id)
    if (projectIds.length > 0) {
      await supabase
        .from('tasks')
        .update({ monday_state: 'deleted' })
        .in('project_id', projectIds)
        .not('monday_subitem_id', 'is', null)
        .not('monday_subitem_id', 'in', `(${seenSubitemIds.map(id => `"${id}"`).join(',')})`)
    }
  }
}
