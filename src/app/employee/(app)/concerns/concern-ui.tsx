'use client'

import { CONCERN_STATUS_STYLES } from '@/lib/concerns/shared'
import type { ConcernStatus } from '@/types'

export { When } from '@/components/ui/when'

export function ConcernStatusPill({ status }: { status: ConcernStatus }) {
  const s = CONCERN_STATUS_STYLES[status] ?? CONCERN_STATUS_STYLES.withdrawn
  return <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap" style={{ background: s.bg, color: s.fg }} data-testid="concern-status">{s.label}</span>
}

export function UrgentTag() {
  return <span className="ml-1 inline-flex px-1.5 py-px rounded-full text-[10.5px] font-bold align-middle" style={{ background: '#fee2e2', color: '#b91c1c' }}>Urgent</span>
}
