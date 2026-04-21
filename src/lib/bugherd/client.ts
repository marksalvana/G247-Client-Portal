const BUGHERD_API_URL = 'https://www.bugherd.com/api_v2'

function authHeader() {
  const key = process.env.BUGHERD_API_KEY
  if (!key) throw new Error('BUGHERD_API_KEY is not set')
  // BugHerd uses Basic auth: api_key as username, 'x' as password
  const token = Buffer.from(`${key}:x`).toString('base64')
  return `Basic ${token}`
}

async function bugherdGet(path: string) {
  const res = await fetch(`${BUGHERD_API_URL}${path}`, {
    headers: { Authorization: authHeader(), Accept: 'application/json' },
    next: { revalidate: 60 },
  })
  if (!res.ok) throw new Error(`BugHerd API ${res.status}: ${res.statusText}`)
  return res.json()
}

export type BugHerdColumn = { id: number; name: string; position?: number }
export type BugHerdTask = {
  id: number
  description?: string
  status?: string
  priority_id?: number
  column_id?: number | null
  created_at?: string
  updated_at?: string
}

export async function getProjectColumns(projectId: string): Promise<BugHerdColumn[]> {
  const json = await bugherdGet(`/projects/${projectId}/columns.json`)
  return json?.columns ?? []
}

export async function getProjectTasks(projectId: string): Promise<BugHerdTask[]> {
  // Pull every page (50 per page) until an empty page comes back.
  const all: BugHerdTask[] = []
  for (let page = 1; page <= 20; page++) {
    const json = await bugherdGet(`/projects/${projectId}/tasks.json?page=${page}`)
    const batch: BugHerdTask[] = json?.tasks ?? []
    if (batch.length === 0) break
    all.push(...batch)
    if (batch.length < 50) break
  }
  return all
}

export type SiteStats = {
  total: number
  pendingClientReview: number
  byStatus: Record<string, number>
  clientReviewColumn?: { id: number; name: string } | null
}

export async function getSiteStats(projectId: string): Promise<SiteStats> {
  const [columns, tasks] = await Promise.all([
    getProjectColumns(projectId),
    getProjectTasks(projectId),
  ])

  const clientReviewCol = columns.find(c => c.name?.toLowerCase().includes('client review')) ?? null

  const byStatus: Record<string, number> = {}
  let pendingClientReview = 0
  for (const t of tasks) {
    const s = t.status ?? 'unknown'
    byStatus[s] = (byStatus[s] ?? 0) + 1
    if (clientReviewCol && t.column_id === clientReviewCol.id) pendingClientReview++
  }

  return {
    total: tasks.length,
    pendingClientReview,
    byStatus,
    clientReviewColumn: clientReviewCol ? { id: clientReviewCol.id, name: clientReviewCol.name } : null,
  }
}
