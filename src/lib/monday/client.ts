const MONDAY_API_URL = 'https://api.monday.com/v2'

async function mondayQuery(query: string, variables?: Record<string, unknown>) {
  const res = await fetch(MONDAY_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: process.env.MONDAY_API_TOKEN!,
      'API-Version': '2024-01',
    },
    body: JSON.stringify({ query, variables }),
    next: { revalidate: 300 },
  })

  if (!res.ok) throw new Error(`Monday API error: ${res.statusText}`)
  const json = await res.json()
  if (json.errors) throw new Error(json.errors[0]?.message ?? 'Monday API error')
  return json.data
}

export async function getBoardItems(boardId: string) {
  const data = await mondayQuery(`
    query ($boardId: ID!) {
      boards(ids: [$boardId]) {
        id
        name
        items_page(limit: 100) {
          items {
            id
            name
            state
            column_values {
              id
              text
              value
            }
          }
        }
      }
    }
  `, { boardId })
  return data?.boards?.[0] ?? null
}

// Lean item fragment. Subitems are included inline (lean fields only — no
// nested board.columns) so that cron-driven sync picks them up in a single
// call. The subitem board's columns are fetched once per sync run via
// getSubitemBoardColumns and threaded into the normalizer separately.
//
// Mirror + formula cells return useless `text` (literal "Column value type
// is not supported" / empty) — pull `display_value` via fragments so the
// extractors can fall back when needed.
const ITEM_FRAGMENT = `
  id
  name
  state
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

export async function getItemSubitems(itemId: string) {
  const data = await mondayQuery(`
    query ($itemId: ID!) {
      items(ids: [$itemId]) {
        subitems {
          id
          name
          state
          column_values { id text value }
        }
      }
    }
  `, { itemId })
  return data?.items?.[0]?.subitems ?? []
}

// The subitem board's columns — used to resolve subitem statuses/checkboxes
// against the right column IDs. Derived from the parent board's subtasks
// column settings (boardIds: [subitemBoardId]).
export async function getSubitemBoardColumns(parentBoardId: string) {
  const head = await mondayQuery(`
    query ($boardId: ID!) {
      boards(ids: [$boardId]) {
        columns { id type settings_str }
      }
    }
  `, { boardId: parentBoardId })
  const cols = head?.boards?.[0]?.columns ?? []
  const subtasks = cols.find((c: any) => c.type === 'subtasks')
  if (!subtasks) return []
  let subitemBoardId: string | null = null
  try {
    const settings = JSON.parse(subtasks.settings_str ?? '{}')
    subitemBoardId = (settings.boardIds ?? settings.board_ids ?? [])[0] ?? null
  } catch {
    return []
  }
  if (!subitemBoardId) return []
  const data = await mondayQuery(`
    query ($boardId: ID!) {
      boards(ids: [$boardId]) {
        columns { id title type }
      }
    }
  `, { boardId: subitemBoardId })
  return data?.boards?.[0]?.columns ?? []
}

// Fetches only board metadata (columns, groups) without any items.
// Used by paged sync to rehydrate column definitions on subsequent pages
// without re-downloading 200+ items.
export async function getBoardMetadata(boardId: string) {
  const data = await mondayQuery(`
    query ($boardId: ID!) {
      boards(ids: [$boardId]) {
        id
        name
        columns { id title type }
        groups { id title color }
      }
    }
  `, { boardId })
  return data?.boards?.[0] ?? null
}

// Fetches only the first items page of a board. Returns board metadata
// (columns, groups) alongside the page. Caller is responsible for
// following the returned cursor via getBoardItemsPage.
export async function getBoardFirstPage(boardId: string, pageLimit = 200) {
  const data = await mondayQuery(`
    query ($boardId: ID!, $limit: Int!) {
      boards(ids: [$boardId]) {
        id
        name
        columns { id title type }
        groups { id title color }
        items_page(limit: $limit) {
          cursor
          items { ${ITEM_FRAGMENT} }
        }
      }
    }
  `, { boardId, limit: pageLimit })
  return data?.boards?.[0] ?? null
}

export async function getBoardItemsPage(cursor: string, pageLimit = 200) {
  const data = await mondayQuery(`
    query ($cursor: String!, $limit: Int!) {
      next_items_page(limit: $limit, cursor: $cursor) {
        cursor
        items { ${ITEM_FRAGMENT} }
      }
    }
  `, { cursor, limit: pageLimit })
  return data?.next_items_page ?? { cursor: null, items: [] }
}

// Convenience wrapper that loops through every page — used by callers
// that don't need incremental streaming. The per-page endpoints bypass
// this and use getBoardFirstPage / getBoardItemsPage directly.
export async function getBoardWithItems(boardId: string) {
  const board = await getBoardFirstPage(boardId)
  if (!board) return null

  const items = [...(board.items_page?.items ?? [])]
  let cursor: string | null = board.items_page?.cursor ?? null

  for (let guard = 0; cursor && guard < 50; guard++) {
    const next = await getBoardItemsPage(cursor)
    items.push(...(next?.items ?? []))
    cursor = next?.cursor ?? null
  }

  return { ...board, items_page: { items } }
}

export async function getItemAssets(itemId: string) {
  const data = await mondayQuery(`
    query ($itemId: ID!) {
      items(ids: [$itemId]) {
        id
        name
        assets {
          id
          name
          url
          public_url
          file_extension
          uploaded_by { name }
          created_at
        }
      }
    }
  `, { itemId })
  return data?.items?.[0]?.assets ?? []
}

export async function getMyBoards() {
  const data = await mondayQuery(`
    query {
      boards(limit: 50, order_by: created_at) {
        id
        name
        description
        state
        items_count
      }
    }
  `)
  return data?.boards ?? []
}

export async function createItem(boardId: string, itemName: string, columnValues?: Record<string, string>) {
  const data = await mondayQuery(`
    mutation ($boardId: ID!, $itemName: String!, $columnValues: JSON) {
      create_item(board_id: $boardId, item_name: $itemName, column_values: $columnValues) {
        id
        name
      }
    }
  `, { boardId, itemName, columnValues: columnValues ? JSON.stringify(columnValues) : undefined })
  return data?.create_item
}

export async function createItemUpdate(itemId: string, body: string) {
  const data = await mondayQuery(`
    mutation ($itemId: ID!, $body: String!) {
      create_update(item_id: $itemId, body: $body) {
        id
      }
    }
  `, { itemId, body })
  return data?.create_update
}

export async function updateItemStatus(boardId: string, itemId: string, columnId: string, value: string) {
  const data = await mondayQuery(`
    mutation ($boardId: ID!, $itemId: ID!, $columnId: String!, $value: JSON!) {
      change_column_value(board_id: $boardId, item_id: $itemId, column_id: $columnId, value: $value) {
        id
      }
    }
  `, { boardId, itemId, columnId, value: JSON.stringify({ label: value }) })
  return data?.change_column_value
}

// Set a status column by the index of one of its labels (more robust than
// label-by-text when the label string is uncertain). Use updateItemStatus when
// you know the exact label text.
export async function updateItemStatusByIndex(boardId: string, itemId: string, columnId: string, index: number) {
  const data = await mondayQuery(`
    mutation ($boardId: ID!, $itemId: ID!, $columnId: String!, $value: JSON!) {
      change_column_value(board_id: $boardId, item_id: $itemId, column_id: $columnId, value: $value) {
        id
      }
    }
  `, { boardId, itemId, columnId, value: JSON.stringify({ index }) })
  return data?.change_column_value
}

// Update several columns on one item in a single mutation. Used by the
// approval flow so the subitem's status, feedback, approver, and date all
// land in one Monday round-trip. `columnValues` keys are column IDs;
// values are whatever Monday's API expects for that column type:
//   status — { label: "Approved" }
//   text   — "Some text"
//   date   — { date: "YYYY-MM-DD" }
export async function updateMultipleColumnValues(boardId: string, itemId: string, columnValues: Record<string, unknown>) {
  const data = await mondayQuery(`
    mutation ($boardId: ID!, $itemId: ID!, $columnValues: JSON!) {
      change_multiple_column_values(board_id: $boardId, item_id: $itemId, column_values: $columnValues) {
        id
      }
    }
  `, { boardId, itemId, columnValues: JSON.stringify(columnValues) })
  return data?.change_multiple_column_values
}

// Resolve the subitem-board id from a parent board's `subtasks` column.
// Returns null if the board has no subitems configured.
export async function getSubitemBoardId(parentBoardId: string): Promise<string | null> {
  const data = await mondayQuery(`
    query ($boardId: ID!) {
      boards(ids: [$boardId]) {
        columns { id type settings_str }
      }
    }
  `, { boardId: parentBoardId })
  const cols: any[] = data?.boards?.[0]?.columns ?? []
  const subtasks = cols.find(c => c.type === 'subtasks')
  if (!subtasks) return null
  try {
    const settings = JSON.parse(subtasks.settings_str ?? '{}')
    return (settings.boardIds ?? settings.board_ids ?? [])[0] ?? null
  } catch {
    return null
  }
}
