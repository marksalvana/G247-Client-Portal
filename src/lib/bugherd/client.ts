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
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    const snippet = body.slice(0, 200)
    const err: any = new Error(`BugHerd ${res.status} on ${path}${snippet ? `: ${snippet}` : ''}`)
    err.status = res.status
    throw err
  }
  return res.json()
}

export type BugHerdProject = { id: number; name: string; organization?: { name?: string } }

export async function listAccessibleProjects(): Promise<BugHerdProject[]> {
  const json = await bugherdGet(`/projects.json`)
  return json?.projects ?? []
}

export type BugHerdColumn = { id: number; name: string; position?: number }
export type BugHerdTask = {
  id: number
  description?: string
  status?: string
  priority_id?: number
  column_id?: number | null
  tag_names?: string[]
  created_at?: string
  updated_at?: string
}

export async function getProjectColumns(projectId: string): Promise<BugHerdColumn[]> {
  // Not part of the documented v2 API — returns 422 on many accounts.
  // We try it anyway so clients that do expose it can benefit.
  try {
    const json = await bugherdGet(`/projects/${projectId}/columns.json`)
    return json?.columns ?? json?.board_columns ?? []
  } catch {
    return []
  }
}

export async function getProjectTasks(projectId: string): Promise<BugHerdTask[]> {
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
  pendingSource: 'column' | 'tag' | 'feedback-status'
  byStatus: Record<string, number>
  clientReviewColumn?: { id: number; name: string } | null
}

export async function getSiteStats(projectId: string): Promise<SiteStats> {
  const [columns, tasks] = await Promise.all([
    getProjectColumns(projectId),
    getProjectTasks(projectId),
  ])

  const clientReviewCol = columns.find(c => {
    const n = c.name?.toLowerCase() ?? ''
    return n.includes('client') && (n.includes('approval') || n.includes('review'))
  }) ?? null

  const byStatus: Record<string, number> = {}
  let pendingClientReview = 0
  let pendingSource: SiteStats['pendingSource'] = 'feedback-status'

  if (clientReviewCol) {
    pendingSource = 'column'
    for (const t of tasks) {
      const s = t.status ?? 'unknown'
      byStatus[s] = (byStatus[s] ?? 0) + 1
      if (t.column_id === clientReviewCol.id) pendingClientReview++
    }
  } else {
    // Fallback 1: tasks tagged with any "client approval" / "client review" variant
    const tagMatches = tasks.filter(t =>
      (t.tag_names ?? []).some(tag => {
        const n = tag.toLowerCase().replace(/[-_]/g, ' ')
        return n.includes('client') && (n.includes('approval') || n.includes('review'))
      })
    ).length

    for (const t of tasks) {
      const s = t.status ?? 'unknown'
      byStatus[s] = (byStatus[s] ?? 0) + 1
    }

    if (tagMatches > 0) {
      pendingSource = 'tag'
      pendingClientReview = tagMatches
    } else {
      // Fallback 2: BugHerd's built-in "feedback" bucket — unactioned client reports.
      pendingSource = 'feedback-status'
      pendingClientReview = byStatus['feedback'] ?? 0
    }
  }

  return {
    total: tasks.length,
    pendingClientReview,
    pendingSource,
    byStatus,
    clientReviewColumn: clientReviewCol ? { id: clientReviewCol.id, name: clientReviewCol.name } : null,
  }
}
