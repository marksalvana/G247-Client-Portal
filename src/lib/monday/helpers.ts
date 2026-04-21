export function extractColumnValue(item: any, columns: any[], type: string) {
  const col = columns.find((c: any) => c.type === type)
  if (!col) return null
  return item.column_values?.find((cv: any) => cv.id === col.id)?.text ?? null
}

export function computeProgress(item: any, columns: any[], statusText: string): number {
  const subs = item.subitems ?? []
  if (subs.length > 0) {
    const statusCol = columns.find((c: any) => c.type === 'color')
    const done = subs.filter((s: any) => {
      const t = (s.column_values?.find((cv: any) => cv.id === statusCol?.id)?.text ?? '').toLowerCase()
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
    tasks:      (item.subitems ?? []).map((s: any) => ({
      id:     s.id,
      name:   s.name,
      status: extractColumnValue(s, columns, 'color') ?? '',
    })),
    assignee,
    company_id: companyId,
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
