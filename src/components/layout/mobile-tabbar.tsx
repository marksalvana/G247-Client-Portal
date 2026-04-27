'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'

interface NavItem {
  id: string
  label: string
  icon: string
  href: string
  badge?: number
}

export function MobileTabBar({ navItems }: { navItems: NavItem[] }) {
  const pathname = usePathname()
  // Cap to 5 items so the bar stays usable at small widths.
  const items = navItems.slice(0, 5)

  return (
    <nav
      className="md:hidden fixed bottom-0 inset-x-0 z-30 flex justify-around items-stretch border-t"
      style={{
        background: '#141414',
        borderColor: 'rgba(255,255,255,0.07)',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      {items.map(item => {
        const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href))
        return (
          <Link
            key={item.id}
            href={item.href}
            className={cn(
              'flex-1 flex flex-col items-center justify-center gap-0.5 py-2 text-[10.5px] font-semibold relative transition-colors',
              isActive ? 'text-white' : 'text-white/55 hover:text-white/85'
            )}
          >
            {isActive && (
              <span
                aria-hidden
                className="absolute top-0 left-1/2 -translate-x-1/2 h-[3px] w-10 rounded-b-full"
                style={{ background: '#D42020' }}
              />
            )}
            <span className="text-[18px] leading-none">{item.icon}</span>
            <span className="leading-tight truncate max-w-[68px] text-center">{item.label}</span>
            {item.badge && item.badge > 0 && (
              <span
                className="absolute top-1 right-[20%] text-[9px] font-bold text-white px-1.5 py-px rounded-full"
                style={{ background: '#D42020' }}
              >
                {item.badge}
              </span>
            )}
          </Link>
        )
      })}
    </nav>
  )
}
