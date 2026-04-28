export function extractColumnValue(item: any, columns: any[], type: string) {
  const col = columns.find((c: any) => c.type === type)
  if (!col) return null
  return item.column_values?.find((cv: any) => cv.id === col.id)?.text ?? null
}

// Lookup a column value by (case-insensitive) title match. Used for fields
// where the Monday column's *type* isn't a reliable disambiguator — e.g.
// boards have multiple status / dropdown columns and we only want the one
// titled "Brand" / "Brands".
export function extractColumnByTitle(item: any, columns: any[], titleContains: string): string | null {
  const needle = titleContains.toLowerCase()
  const col = columns.find((c: any) => (c.title ?? '').toLowerCase().includes(needle))
  if (!col) return null
  const text = item.column_values?.find((cv: any) => cv.id === col.id)?.text ?? null
  if (!text) return null
  const trimmed = String(text).trim()
  return trimmed.length > 0 ? trimmed : null
}

// Monday's checkbox column returns text === "v" when ticked, "" otherwise.
// We match the column by title (case-insensitive contains) so boards with
// any "Completed" / "Done" style checkbox all flow through the same path.
export function extractCompletedCheckbox(item: any, columns: any[]): boolean {
  const col = columns.find((c: any) => {
    if (c.type !== 'checkbox') return false
    const t = (c.title ?? '').toLowerCase()
    return t.includes('complet') || t.includes('done')
  })
  if (!col) return false
  const cv = item.column_values?.find((v: any) => v.id === col.id)
  if (!cv) return false
  if ((cv.text ?? '').trim().length > 0) return true
  try {
    const parsed = cv.value ? JSON.parse(cv.value) : null
    return parsed?.checked === 'true' || parsed?.checked === true
  } catch {
    return false
  }
}

function subitemColumns(sub: any, fallback: any[]): any[] {
  const cols = sub?.board?.columns
  return Array.isArray(cols) && cols.length > 0 ? cols : fallback
}

export function computeProgress(item: any, columns: any[], statusText: string, subColumns?: any[]): number {
  const subs = item.subitems ?? []
  if (subs.length > 0) {
    const done = subs.filter((s: any) => {
      // Prefer the subitem board's columns (passed in by the sync) since
      // they have the right column IDs for matching the subitem's
      // column_values. Fall back to whatever columns the subitem carries
      // inline, then to the parent board as a last resort.
      const subCols = (subColumns && subColumns.length > 0) ? subColumns : subitemColumns(s, columns)
      if (extractCompletedCheckbox(s, subCols)) return true
      const t = (extractColumnValue(s, subCols, 'color') ?? '').toLowerCase()
      return t === 'done' || t.includes('complet')
    }).length
    return Math.round((done / subs.length) * 100)
  }
  const s = statusText.toLowerCase()
  if (s === 'done' || s.includes('complet')) return 100
  if (s.includes('progress') || s.includes('working')) return 50
  return 0
}

export function normalizeMondayItem(item: any, columns: any[], companyId?: string, subColumns?: any[]) {
  const status  = extractColumnValue(item, columns, 'color') ?? ''
  const dueDate = extractColumnValue(item, columns, 'date')
  const assignee = extractColumnValue(item, columns, 'multiple-person')
    ?? extractColumnValue(item, columns, 'person')
  const brand = extractColumnByTitle(item, columns, 'brand')

  return {
    id:         item.id,
    name:       item.name,
    status,
    brand,
    category:   item.group?.title ?? '',
    progress:   computeProgress(item, columns, status, subColumns),
    due_date:   dueDate,
    tasks:      (item.subitems ?? []).map((s: any) => {
      const subCols = (subColumns && subColumns.length > 0) ? subColumns : subitemColumns(s, columns)
      const checked = extractCompletedCheckbox(s, subCols)
      const rawStatus = extractColumnValue(s, subCols, 'color') ?? ''
      return {
        id:     s.id,
        name:   s.name,
        status: checked ? 'Done' : rawStatus,
      }
    }),
    assignee,
    company_id: companyId,
  }
}

// Normalize a single subitem (used by sync which reaches into subitems directly).
// `subCols` should be the subitem board's columns when available; falling back
// to the parent board's columns (correctness degrades, but sync doesn't crash).
export function normalizeMondaySubitem(sub: any, parentColumns: any[], subCols?: any[]) {
  const cols = (subCols && subCols.length > 0) ? subCols : subitemColumns(sub, parentColumns)
  const checked = extractCompletedCheckbox(sub, cols)
  const rawStatus = extractColumnValue(sub, cols, 'color') ?? ''
  const dueDate = extractColumnValue(sub, cols, 'date')
  return {
    id:       sub.id,
    name:     sub.name,
    status:   checked ? 'Done' : rawStatus,
    due_date: dueDate,
  }
}

// Map a raw Monday status label to a client-friendly phrase. Falls back to
// the raw label so unknown values still render (StatusBadge will pick a
// neutral colour).
export function clientFriendlyStatus(status: string | null | undefined): string {
  if (!status) return 'Not Started'
  const s = status.toLowerCase()
  if (isCompleted(status)) return 'Completed'
  if (s.includes('stuck')) return 'Needs Attention'
  if (s.includes('on hold') || s.includes('feedback') || s.includes('waiting') || s.includes('approval')) return 'Awaiting Your Input'
  if (s.includes('review')) return 'In Review'
  if (s.includes('progress') || s.includes('working')) return 'In Progress'
  if (s === 'not started' || s === '') return 'Not Started'
  return status
}

// A project is "running late" when its due date has passed and it isn't
// already completed (either by status or by sitting in a Completed /
// Archived Monday group).
export function isRunningLate(project: { due_date?: string | null; status?: string | null; category?: string | null }): boolean {
  if (!project?.due_date) return false
  if (isCompleted(project.status ?? '')) return false
  if (isCompletedOrArchivedGroup(project.category)) return false
  const due = new Date(project.due_date)
  if (Number.isNaN(due.getTime())) return false
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return due.getTime() < today.getTime()
}

// Fuzzy checks used by dashboard components
export function isCompleted(status: string) {
  const s = status.toLowerCase()
  return s === 'completed' || s === 'done' || s.includes('complet')
}

export function isAwaitingFeedback(status: string) {
  const s = status.toLowerCase()
  return s === 'awaiting feedback' || s.includes('feedback') || s.includes('stuck') || s.includes('waiting')
}

// Projects in Monday groups like "On Hold - Waiting on client/Quote approval etc."
// are surfaced in the Approvals tab instead of the Projects tab.
export function isOnHoldGroup(category: string | null | undefined) {
  if (!category) return false
  return category.toLowerCase().includes('on hold')
}

// Projects that live in Monday groups titled "Completed" / "Archived"
// (or any name containing those words) only appear under the Completed
// filter — they're hidden from Active and All.
export function isCompletedOrArchivedGroup(category: string | null | undefined) {
  if (!category) return false
  const c = category.toLowerCase()
  return c.includes('complet') || c.includes('archiv')
}

// The "current" subitem of a project is the first non-completed, non-deleted task.
// Used by the client dashboard summary cards to classify a project by the subitem
// it is currently waiting on.
export function getCurrentTask(tasks: any[] | null | undefined) {
  if (!Array.isArray(tasks)) return null
  const active = tasks
    .filter((t: any) => t?.monday_state === 'active' && !isCompleted(t?.status ?? ''))
    .sort((a: any, b: any) => {
      const sa = a.sort_order ?? 0, sb = b.sort_order ?? 0
      if (sa !== sb) return sa - sb
      const ca = a.created_at ? new Date(a.created_at).getTime() : 0
      const cb = b.created_at ? new Date(b.created_at).getTime() : 0
      return ca - cb
    })
  return active[0] ?? null
}

export type FeedbackBucket = 'quote' | 'approve' | null

export function taskFeedbackBucket(taskName: string | null | undefined): FeedbackBucket {
  if (!taskName) return null
  const n = taskName.toLowerCase()
  // Stems so 'Quote', 'Quotation', 'Quoting' all match; same for 'Approve / Approval'.
  if (n.includes('quot'))   return 'quote'
  if (n.includes('approv')) return 'approve'
  return null
}

export function projectFeedbackBucket(project: any): FeedbackBucket {
  const current = getCurrentTask(project?.tasks)
  return taskFeedbackBucket(current?.name)
}
