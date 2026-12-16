import { cn } from '@/lib/utils'

export function Card({ children, className, onClick, ...rest }: {
  children: React.ReactNode
  className?: string
  onClick?: () => void
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'onClick' | 'className' | 'children'>) {
  return (
    <div
      {...rest}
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

export function StatCard({ label, value, sub, color, icon, onClick, size = 'md' }: {
  label: string
  value: number | string
  sub?: string
  color: string
  icon?: string
  onClick?: () => void
  size?: 'md' | 'sm'   // sm: compact (dashboard)
}) {
  const sm = size === 'sm'
  return (
    <Card className={cn('relative overflow-hidden', sm ? '!px-3 !py-2.5' : '!p-4 md:!p-5')} onClick={onClick}>
      <div className={cn('absolute opacity-[0.05]', sm ? '-top-1 -right-1 text-[30px]' : '-top-2 -right-2 text-[44px] md:text-[52px]')} style={{ color }}>{icon}</div>
      <div className={cn('font-bold text-gray-400 uppercase tracking-wide truncate', sm ? 'text-[9.5px] mb-1' : 'text-[10.5px] md:text-[11px] mb-1.5 md:mb-2')}>{label}</div>
      <div className={cn('font-extrabold leading-none', sm ? 'text-[20px]' : 'text-[26px] md:text-[34px]')} style={{ color }}>{value}</div>
      {sub && <div className={cn('text-gray-400 truncate', sm ? 'text-[10.5px] mt-1' : 'text-[11px] md:text-xs mt-1.5')}>{sub}</div>}
    </Card>
  )
}
