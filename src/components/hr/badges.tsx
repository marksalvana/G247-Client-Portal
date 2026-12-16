import { ROLE_LABELS } from '@/lib/portal'

const ROLE_COLORS: Record<string, string> = { superadmin: '#D42020', pm: '#2563eb', employee: '#0284c7' }

export function RoleBadge({ role, isHr }: { role: string; isHr?: boolean | null }) {
  const c = ROLE_COLORS[role] ?? '#6b7280'
  return (
    <span className="inline-flex items-center gap-1 flex-wrap">
      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap" style={{ background: c + '18', color: c }}>{ROLE_LABELS[role] ?? role}</span>
      {isHr && role !== 'superadmin' && <span className="text-[10.5px] font-bold px-1.5 py-0.5 rounded-full" style={{ background: '#f3e8ff', color: '#7c3aed' }}>HR</span>}
    </span>
  )
}

export function EmployeeStatus({ status }: { status?: string | null }) {
  const inactive = status === 'inactive'
  return (
    <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap"
      style={inactive ? { background: '#f3f4f6', color: '#6b7280' } : { background: '#dcfce7', color: '#15803d' }}>
      {inactive ? 'Deactivated' : 'Active'}
    </span>
  )
}
