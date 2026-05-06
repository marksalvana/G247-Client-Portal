// ─────────────────────────────────────────────────────────────────────────────
// Monday "Client Quoting" board (4152280364) — live-fetch helpers.
// Quotes are read directly from Monday on every page load (small board, ~60
// items) and filtered by the "🚫 Client email" mirror column for client users.
// PMs / superadmins receive every quote.
// ─────────────────────────────────────────────────────────────────────────────

import { findColumnByTitle, getCellByTitle, getCellByColumnId, parseFiles, parseNumber, parseDateOrNull } from './helpers'

// Read the resolved string from a column cell, preferring `display_value`
// (set by the MirrorValue fragment) when `text` is unhelpful — Monday returns
// the literal string "Column value type is not supported" for mirrors via the
// standard text field.
function getResolvedText(cell: any): string | null {
  if (!cell) return null
  const display = (cell.display_value ?? '').trim()
  if (display) return display
  const text = (cell.text ?? '').trim()
  if (!text || text === 'Column value type is not supported') return null
  return text
}

export const QUOTES_BOARD_ID = '4152280364'

// Cache tag busted whenever a quote is approved/rejected so the actor sees
// the new status immediately. Imported by the decision API route.
export const QUOTES_CACHE_TAG     = 'monday-quotes'
export const BOARD_META_CACHE_TAG = 'monday-board-meta'

const MONDAY_API_URL = 'https://api.monday.com/v2'

type CacheOpts =
  | { cache: 'no-store' }
  | { revalidate: number; tags?: string[] }

async function mondayQuery(query: string, variables: Record<string, unknown> | undefined, cacheOpts: CacheOpts) {
  const next: any = {}
  let cache: RequestCache | undefined
  if ('cache' in cacheOpts) {
    cache = cacheOpts.cache
  } else {
    next.revalidate = cacheOpts.revalidate
    if (cacheOpts.tags) next.tags = cacheOpts.tags
  }

  const res = await fetch(MONDAY_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: process.env.MONDAY_API_TOKEN!,
      'API-Version': '2024-01',
    },
    body: JSON.stringify({ query, variables }),
    ...(cache ? { cache } : {}),
    ...(Object.keys(next).length ? { next } : {}),
  })
  if (!res.ok) throw new Error(`Monday API error: ${res.statusText}`)
  const json = await res.json()
  if (json.errors) throw new Error(json.errors[0]?.message ?? 'Monday API error')
  return json.data
}

// Per-call helpers map to the change-rates we expect:
//   `quotesContent` — board items + columns. Cache 60s, busted on action.
//   `boardMeta`     — column definitions, label indices. Cache 1h.
//   `noStore`       — write-path / authorisation reads. Always fresh.
const quotesContent = (query: string, variables?: Record<string, unknown>) =>
  mondayQuery(query, variables, { revalidate: 60, tags: [QUOTES_CACHE_TAG] })
const boardMeta = (query: string, variables?: Record<string, unknown>) =>
  mondayQuery(query, variables, { revalidate: 3600, tags: [BOARD_META_CACHE_TAG] })
const noStore = (query: string, variables?: Record<string, unknown>) =>
  mondayQuery(query, variables, { cache: 'no-store' })

// Mirror & formula columns (e.g. "🚫 Client email", subitem "Subtotal") return
// "Column value type is not supported" / empty for plain `text`. Use the
// MirrorValue + FormulaValue fragments so we can read the Monday-computed
// `display_value` instead.
const QUOTE_FRAGMENT = `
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
      ... on FormulaValue { display_value }
    }
  }
`

export type QuoteLineItem = {
  id: string
  description: string
  quantity: number | null
  price:    number | null
  subtotal: number | null
}

export type Quote = {
  mondayItemId:   string
  name:           string
  status:         string                 // "Initial Proposal" | "Proposal sent" | "Won" | "Lost"
  total:          number | null
  currency:       string | null
  clientEmail:    string | null
  projectSummary: string | null
  mainTasks:      string | null
  estLeadtime:    string | null
  quoteId:        string | null          // 🚫 Q. ID
  quoteDate:      string | null
  sentDate:       string | null
  decisionDate:   string | null
  createDate:     string | null
  link:           string | null
  files:          { name: string; url: string; ext?: string }[]
  lineItems:      QuoteLineItem[]
  groupTitle:     string
}

function normalizeQuote(item: any, columns: any[], subColumns: any[]): Quote {
  const status         = getResolvedText(getCellByTitle(item, columns, 'Q. Stage')) ?? ''
  const totalRaw       = getResolvedText(getCellByTitle(item, columns, '🚫 Q. Total2'))
                       ?? getResolvedText(getCellByTitle(item, columns, '🚫 Q. Total'))
  const currency       = getResolvedText(getCellByTitle(item, columns, 'Q. Currency'))
  const clientEmail    = getResolvedText(getCellByTitle(item, columns, '🚫 Client email'))
  const projectSummary = getResolvedText(getCellByTitle(item, columns, 'Project Summary'))
  const mainTasks      = getResolvedText(getCellByTitle(item, columns, 'Main Tasks'))
  const estLeadtime    = getResolvedText(getCellByTitle(item, columns, 'Est. Leadtime'))
  const quoteId        = getResolvedText(getCellByTitle(item, columns, '🚫 Q. ID'))
  // Q. Link is a formula column; Monday's items_page often returns its text
  // as empty. Fall back to a URL we construct from the item id so PMs and
  // superadmins always have a working "Open in Monday" link.
  const formulaLink    = getCellByTitle(item, columns, 'Q. Link')?.text?.trim() || null
  const link           = formulaLink && formulaLink.startsWith('http')
    ? formulaLink
    : `https://g247ww.monday.com/boards/${QUOTES_BOARD_ID}/pulses/${item.id}`
  const files          = parseFiles(getCellByTitle(item, columns, 'Q. Files'))

  const quoteDate      = parseDateOrNull(getCellByTitle(item, columns, 'Q. Date')?.text)
  const sentDate       = parseDateOrNull(getCellByTitle(item, columns, 'Sent Date')?.text)
  const decisionDate   = parseDateOrNull(getCellByTitle(item, columns, 'Decision Date')?.text)
  const createDate     = parseDateOrNull(getCellByTitle(item, columns, 'Create Date')?.text)

  const subItems = Array.isArray(item.subitems) ? item.subitems : []
  const lineItems: QuoteLineItem[] = subItems.map((s: any) => {
    const description = getResolvedText(getCellByTitle(s, subColumns, 'Description')) ?? s.name ?? ''
    const quantity    = parseNumber(getResolvedText(getCellByTitle(s, subColumns, 'Quantity/Hours')))
    const price       = parseNumber(getResolvedText(getCellByTitle(s, subColumns, 'Price')))
    // The Subtotal column on subitems is a formula. Monday returns its
    // computed value as `display_value` ("2,340.00") — the exact number
    // shown in the Monday UI. That's what we want to display.
    const subtotal    = parseNumber(getResolvedText(getCellByTitle(s, subColumns, 'Subtotal')))
    return { id: s.id, description, quantity, price, subtotal }
  })

  // Q. Total on the parent (formula + mirror-sum) is not evaluated by Monday's
  // API — it always comes back as "null" / empty. The Monday-rendered Q. Total
  // is a simple SUM of the subitem Subtotal column, so we sum the same
  // display_values Monday returns for each line item. This matches Monday's
  // UI value exactly.
  const total = lineItems.reduce<number | null>((acc, li) => {
    if (li.subtotal == null) return acc
    return (acc ?? 0) + li.subtotal
  }, null) ?? parseNumber(totalRaw)

  return {
    mondayItemId:   String(item.id),
    name:           item.name ?? '',
    status,
    total,
    currency,
    clientEmail,
    projectSummary,
    mainTasks,
    estLeadtime,
    quoteId,
    quoteDate,
    sentDate,
    decisionDate,
    createDate,
    link,
    files,
    lineItems,
    groupTitle:     item.group?.title ?? '',
  }
}

async function getSubitemColumns(): Promise<any[]> {
  // Subitem board id is referenced from the parent board's `subitems` column.
  // For the Client Quoting board it is 4152280724 (from get_board_info).
  // Column definitions are effectively static — cache for an hour.
  const data = await boardMeta(`
    query ($boardId: ID!) {
      boards(ids: [$boardId]) {
        columns { id title type }
      }
    }
  `, { boardId: '4152280724' })
  return data?.boards?.[0]?.columns ?? []
}

async function fetchAllQuotes(): Promise<{ items: any[]; columns: any[]; subColumns: any[] }> {
  const [board, subColumns] = await Promise.all([
    quotesContent(`
      query ($boardId: ID!) {
        boards(ids: [$boardId]) {
          id
          columns { id title type settings_str }
          items_page(limit: 200) {
            cursor
            items { ${QUOTE_FRAGMENT} }
          }
        }
      }
    `, { boardId: QUOTES_BOARD_ID }),
    getSubitemColumns(),
  ])

  const b = board?.boards?.[0]
  if (!b) return { items: [], columns: [], subColumns }

  const items = [...(b.items_page?.items ?? [])]
  let cursor: string | null = b.items_page?.cursor ?? null

  for (let guard = 0; cursor && guard < 20; guard++) {
    const next: any = await quotesContent(`
      query ($cursor: String!) {
        next_items_page(limit: 200, cursor: $cursor) {
          cursor
          items { ${QUOTE_FRAGMENT} }
        }
      }
    `, { cursor })
    items.push(...(next?.next_items_page?.items ?? []))
    cursor = next?.next_items_page?.cursor ?? null
  }

  return { items, columns: b.columns ?? [], subColumns }
}

// Fetch quotes from Monday and return them normalized.
//   filterEmail = string  → only quotes whose Client email matches (case-insensitive).
//   filterEmail = null    → return all quotes (PM / superadmin).
export async function fetchQuotes(filterEmail: string | null): Promise<Quote[]> {
  const { items, columns, subColumns } = await fetchAllQuotes()
  const all = items.map(item => normalizeQuote(item, columns, subColumns))

  if (filterEmail == null) return all

  const target = filterEmail.toLowerCase().trim()
  return all.filter(q => (q.clientEmail ?? '').toLowerCase().trim() === target)
}

// Lightweight ownership probe for the approve/reject API. Reads only the
// Client email mirror — no full normalisation, no subitem fetch, no board
// metadata round-trip. Returns the resolved client email (lowercased) or
// null when the item doesn't exist.
export async function fetchQuoteClientEmail(itemId: string): Promise<string | null> {
  const data = await noStore(`
    query ($itemId: [ID!]!) {
      items(ids: $itemId) {
        id
        column_values(ids: ["lookup_mkwvenec"]) {
          id
          text
          ... on MirrorValue { display_value }
        }
      }
    }
  `, { itemId: [itemId] })
  const item = data?.items?.[0]
  if (!item) return null
  const cell = (item.column_values ?? [])[0]
  return getResolvedText(cell)?.toLowerCase().trim() ?? null
}

// Resolve the index of the Q. Stage label whose name matches `target`. Used by
// the approve/reject route to write a status by index (more robust than label
// text). The Q. Stage labels are effectively static, so we cache for an hour.
// Returns null if the column or label can't be resolved.
export async function resolveStageLabelIndex(target: 'Won' | 'Lost'): Promise<{ columnId: string; index: number } | null> {
  const data = await boardMeta(`
    query ($boardId: ID!) {
      boards(ids: [$boardId]) {
        columns { id title type settings_str }
      }
    }
  `, { boardId: QUOTES_BOARD_ID })
  const cols = data?.boards?.[0]?.columns ?? []
  const col = findColumnByTitle(cols, 'Q. Stage')
  if (!col) return null
  let labels: any[] = []
  try {
    labels = JSON.parse(col.settings_str ?? '{}').labels ?? []
  } catch {
    labels = []
  }
  const match = labels.find((l: any) => (l.label ?? '').toLowerCase() === target.toLowerCase())
  if (!match || typeof match.index !== 'number') return null
  return { columnId: col.id, index: match.index }
}
