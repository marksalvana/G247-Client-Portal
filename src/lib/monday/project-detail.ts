// ─────────────────────────────────────────────────────────────────────────────
// Live-fetch the rich project detail (parent + subitems) directly from Monday.
// Used by the project detail panel so it doesn't depend on the Supabase sync
// having run, or on migration 011 being applied yet. The list views still
// read from Supabase — only the detail-on-open path uses this.
// ─────────────────────────────────────────────────────────────────────────────

import { normalizeMondayItem, normalizeMondaySubitem } from './helpers'

const MONDAY_API_URL = 'https://api.monday.com/v2'
export const PROJECT_DETAIL_CACHE_TAG = 'monday-project-detail'

async function mondayQueryCached(query: string, variables?: Record<string, unknown>) {
  const res = await fetch(MONDAY_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: process.env.MONDAY_API_TOKEN!,
      'API-Version': '2024-01',
    },
    body: JSON.stringify({ query, variables }),
    next: { revalidate: 60, tags: [PROJECT_DETAIL_CACHE_TAG] },
  })
  if (!res.ok) throw new Error(`Monday API error: ${res.statusText}`)
  const json = await res.json()
  if (json.errors) throw new Error(json.errors[0]?.message ?? 'Monday API error')
  return json.data
}

// Item + subitem fragment with MirrorValue / FormulaValue display_value reads
// so mirrors and formulas resolve correctly (Monday returns useless `text`
// for those — same fix we used on the quotes board).
const DETAIL_FRAGMENT = `
  id
  name
  state
  board { id columns { id title type settings_str } }
  group { id title color }
  column_values {
    id
    text
    value
    ... on MirrorValue  { display_value }
    ... on FormulaValue { display_value }
  }
  subitems {
    id
    name
    state
    column_values {
      id
      text
      value
      ... on MirrorValue  { display_value }
      ... on FormulaValue { display_value }
    }
  }
`

export type ProjectDetail = ReturnType<typeof normalizeMondayItem> & {
  monday_item_id: string
  tasks: (ReturnType<typeof normalizeMondaySubitem> & { monday_state: string })[]
}

export async function fetchProjectDetail(mondayItemId: string): Promise<ProjectDetail | null> {
  const data = await mondayQueryCached(`
    query ($itemId: [ID!]!) {
      items(ids: $itemId) { ${DETAIL_FRAGMENT} }
    }
  `, { itemId: [mondayItemId] })

  const item = data?.items?.[0]
  if (!item) return null

  const parentColumns = item.board?.columns ?? []

  // For the subitem normaliser, fetch the subitem board's columns once so we
  // can title-resolve subitem fields (the inline column_values above lack
  // titles).
  let subColumns: any[] = []
  if (Array.isArray(item.subitems) && item.subitems.length > 0) {
    const subtasks = parentColumns.find((c: any) => c.type === 'subtasks')
    let subBoardId: string | null = null
    try {
      // The subtasks column lives on the parent board; its settings expose the
      // subitem-board id. Without it we can't resolve subitem column titles.
      const settingsRaw = (subtasks as any)?.settings_str
      if (settingsRaw) {
        const settings = JSON.parse(settingsRaw)
        subBoardId = (settings.boardIds ?? settings.board_ids ?? [])[0] ?? null
      }
    } catch {}
    // settings_str is on the parent columns in DETAIL_FRAGMENT, so the
    // primary lookup above almost always succeeds. No secondary query needed.
    if (subBoardId) {
      const subBoard = await mondayQueryCached(`
        query ($boardId: ID!) {
          boards(ids: [$boardId]) { columns { id title type } }
        }
      `, { boardId: subBoardId })
      subColumns = subBoard?.boards?.[0]?.columns ?? []
    }
  }

  const normalized = normalizeMondayItem(item, parentColumns, undefined, subColumns)
  const tasks = (item.subitems ?? []).map((sub: any) => ({
    ...normalizeMondaySubitem(sub, parentColumns, subColumns),
    monday_state: sub.state ?? 'active',
  }))

  return {
    ...normalized,
    monday_item_id: String(item.id),
    tasks,
  }
}
