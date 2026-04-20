import { cn } from '@/lib/utils'

interface AvatarProps {
  initials: string
  size?: 'sm' | 'md' | 'lg'
  color?: string
  className?: string
}

const sizeClasses = {
  sm:  'w-7 h-7 text-[10px]',
  md:  'w-9 h-9 text-xs',
  lg:  'w-11 h-11 text-sm',
}

export function Avatar({ initials, size = 'md', color = '#D42020', className }: AvatarProps) {
  return (
    <div
      className={cn('rounded-full flex items-center justify-center text-white font-bold flex-shrink-0', sizeClasses[size], className)}
      style={{ background: color }}
    >
      {initials}
    </div>
  )
}
