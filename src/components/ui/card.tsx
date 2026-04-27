import { cn } from '@/lib/utils'

export function Card({ children, className, onClick }: {
  children: React.ReactNode
  className?: string
  onClick?: () => void
}) {
  return (
    <div
      onClick={onClick}
      className={cn(
        'bg-white rounded-xl p-5 border border-[#e8e6e3] shadow-[0_1px_3px_rgba(0,0,0,0.04)]',
        onClick && 'cursor-pointer hover:shadow-[0_4px_16px_rgba(0,0,0,0.08)] hover:-translate-y-px transition-all',
        className
      )}
    >
      {children}
    </div>
  )
}

export function StatCard({ label, value, sub, color, icon, onClick }: {
  label: string
  value: number | string
  sub?: string
  color: string
  icon?: string
  onClick?: () => void
}) {
  return (
    <Card className="relative overflow-hidden !p-4 md:!p-5" onClick={onClick}>
      <div className="absolute -top-2 -right-2 text-[44px] md:text-[52px] opacity-[0.05]" style={{ color }}>{icon}</div>
      <div className="text-[10.5px] md:text-[11px] font-bold text-gray-400 uppercase tracking-wide mb-1.5 md:mb-2 truncate">{label}</div>
      <div className="text-[26px] md:text-[34px] font-extrabold leading-none" style={{ color }}>{value}</div>
      {sub && <div className="text-[11px] md:text-xs text-gray-400 mt-1.5">{sub}</div>}
    </Card>
  )
}
