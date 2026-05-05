// Mon–Fri counting helpers for the retainer dashboard. No holiday calendar
// yet; we can layer one on later if the agency wants country-specific
// public-holiday support.

export function isWeekday(d: Date): boolean {
  const day = d.getDay()
  return day !== 0 && day !== 6
}

function startOfMonth(ref: Date): Date {
  return new Date(ref.getFullYear(), ref.getMonth(), 1)
}

function endOfMonth(ref: Date): Date {
  return new Date(ref.getFullYear(), ref.getMonth() + 1, 0)
}

function countWeekdaysBetween(start: Date, end: Date): number {
  if (end < start) return 0
  let total = 0
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate())
  const finish = new Date(end.getFullYear(), end.getMonth(), end.getDate())
  while (cursor <= finish) {
    if (isWeekday(cursor)) total += 1
    cursor.setDate(cursor.getDate() + 1)
  }
  return total
}

export function workdaysInMonth(ref: Date = new Date()): number {
  return countWeekdaysBetween(startOfMonth(ref), endOfMonth(ref))
}

// Inclusive of `ref` (so on 1 May, MTD = 1 if 1 May is a weekday).
export function workdaysElapsedInMonth(ref: Date = new Date()): number {
  return countWeekdaysBetween(startOfMonth(ref), ref)
}

export function workdaysRemainingInMonth(ref: Date = new Date()): number {
  const next = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() + 1)
  return countWeekdaysBetween(next, endOfMonth(ref))
}
