import { STATUS_STYLES, type DisplayStatus } from '@/lib/lms/shared'

export function StatusPill({ status }: { status: DisplayStatus }) {
  const s = STATUS_STYLES[status]
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap"
      style={{ background: s.bg, color: s.fg }}>
      {status}
    </span>
  )
}
