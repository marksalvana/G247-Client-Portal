// Leave credit cards (available / entitlement, used, pending) per leave type.
// Used on My Leave and (compact) on the Employee Portal dashboard. No client
// hooks, so it renders in both server and client components.
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { fmtDays, type BalanceSummary } from '@/lib/leave/shared'

export function LeaveCreditCards({ summaries, className = 'mb-6', testId = 'leave-credits', compact = false }: {
  summaries: BalanceSummary[]; className?: string; testId?: string; compact?: boolean
}) {
  return (
    <div className={cn('grid grid-cols-2 lg:grid-cols-5', compact ? 'gap-2.5 md:gap-3' : 'gap-3 md:gap-4', className)} data-testid={testId}>
      {summaries.map(s => (
        <Card key={s.type.id} className={compact ? '!px-3 !py-2.5' : '!p-4'}>
          <div className={cn('flex items-center gap-1.5', compact ? 'mb-1' : 'mb-2')}>
            <span className={cn('rounded-full flex-shrink-0', compact ? 'w-1.5 h-1.5' : 'w-2 h-2')} style={{ background: s.type.color }} />
            <span className={cn('font-bold uppercase tracking-wide text-gray-500 truncate', compact ? 'text-[9.5px]' : 'text-[11px]')} title={s.type.name}>{s.type.name}</span>
          </div>
          {s.available == null ? (
            <>
              <div className={cn('font-extrabold leading-none', compact ? 'text-[18px]' : 'text-[24px]')} style={{ color: s.type.color }}>No limit</div>
              <div className={cn('text-gray-400', compact ? 'text-[10.5px] mt-1' : 'text-[11.5px] mt-1.5')}>{fmtDays(s.used)} taken{s.pending ? ` · ${fmtDays(s.pending)} pending` : ''}</div>
            </>
          ) : (
            <>
              <div className={cn('font-extrabold leading-none', compact ? 'text-[20px]' : 'text-[28px]')} style={{ color: s.type.color }} data-testid={`credit-${s.type.code}`}>
                {Number.isInteger(s.available) ? s.available : s.available.toFixed(1)}
                <span className={cn('font-semibold text-gray-400', compact ? 'text-[11.5px]' : 'text-[13px]')}> / {s.entitled} days</span>
              </div>
              <div className={cn('text-gray-400', compact ? 'text-[10.5px] mt-1 truncate' : 'text-[11.5px] mt-1.5')} title={`available · ${fmtDays(s.used)} used${s.pending ? ` · ${fmtDays(s.pending)} pending` : ''}`}>available · {fmtDays(s.used)} used{s.pending ? ` · ${fmtDays(s.pending)} pending` : ''}</div>
              <div className={cn('rounded-full bg-[#f0eeed] overflow-hidden flex', compact ? 'h-1 mt-2' : 'h-1.5 mt-2.5')}>
                <div style={{ width: `${Math.min(100, s.entitled ? s.used / s.entitled * 100 : 0)}%`, background: s.type.color }} />
                <div style={{ width: `${Math.min(100, s.entitled ? s.pending / s.entitled * 100 : 0)}%`, background: s.type.color, opacity: 0.35 }} />
              </div>
            </>
          )}
        </Card>
      ))}
    </div>
  )
}
