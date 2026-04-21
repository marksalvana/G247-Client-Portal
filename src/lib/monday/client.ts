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

export async function getBoardWithItems(boardId: string) {
  const data = await mondayQuery(`
    query ($boardId: ID!) {
      boards(ids: [$boardId]) {
        id
        name
        columns { id title type }
        groups { id title color }
        items_page(limit: 100) {
          items {
            id
            name
            state
            group { id title color }
            column_values { id text value }
            subitems {
              id
              name
              state
              board { columns { id title type } }
              column_values { id text value }
            }
          }
        }
      }
    }
  `, { boardId })
  return data?.boards?.[0] ?? null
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
