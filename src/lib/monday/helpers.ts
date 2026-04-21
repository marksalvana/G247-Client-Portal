export function extractColumnValue(item: any, columns: any[], type: string) {
  const col = columns.find((c: any) => c.type === type)
  if (!col) return null
  return item.column_values?.find((cv: any) => cv.id === col.id)?.text ?? null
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

export function computeProgress(item: any, columns: any[], statusText: string): number {
  const subs = item.subitems ?? []
  if (subs.length > 0) {
    const done = subs.filter((s: any) => {
      const subCols = subitemColumns(s, columns)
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

export function normalizeMondayItem(item: any, columns: any[], companyId?: string) {
  const status  = extractColumnValue(item, columns, 'color') ?? ''
  const dueDate = extractColumnValue(item, columns, 'date')
  const assignee = extractColumnValue(item, columns, 'multiple-person')
    ?? extractColumnValue(item, columns, 'person')

  return {
    id:         item.id,
    name:       item.name,
    status,
    category:   item.group?.title ?? '',
    progress:   computeProgress(item, columns, status),
    due_date:   dueDate,
    tasks:      (item.subitems ?? []).map((s: any) => {
      const subCols = subitemColumns(s, columns)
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
export function normalizeMondaySubitem(sub: any, parentColumns: any[]) {
  const cols = subitemColumns(sub, parentColumns)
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
