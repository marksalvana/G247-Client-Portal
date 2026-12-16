'use client'

import { useState } from 'react'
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

const MAX_TABS = 5

function ActiveBar() {
  return <span aria-hidden className="absolute top-0 left-1/2 -translate-x-1/2 h-[3px] w-10 rounded-b-full" style={{ background: '#D42020' }} />
}

function Badge({ n }: { n?: number }) {
  return n ? <span className="absolute top-1 right-[20%] text-[9px] font-bold text-white px-1.5 py-px rounded-full" style={{ background: '#D42020' }}>{n}</span> : null
}

export function MobileTabBar({ navItems, homeHref = '/dashboard' }: { navItems: NavItem[]; homeHref?: string }) {
  const pathname = usePathname()
  const [moreOpen, setMoreOpen] = useState(false)
  const isActive = (item: NavItem) => pathname === item.href || (item.href !== homeHref && pathname.startsWith(item.href + '/'))
  // Up to five tabs fit at small widths. With more items, show four and a
  // "More" tab that opens the rest, so every page stays reachable on a phone.
  const overflow = navItems.length > MAX_TABS
  const tabs = overflow ? navItems.slice(0, MAX_TABS - 1) : navItems
  const rest = overflow ? navItems.slice(MAX_TABS - 1) : []
  const restActive = rest.some(isActive)
  const restBadge = rest.reduce((n, i) => n + (i.badge ?? 0), 0)

  const tabClass = (active: boolean) => cn(
    'flex-1 flex flex-col items-center justify-center gap-0.5 py-2 text-[10.5px] font-semibold relative transition-colors',
    active ? 'text-white' : 'text-white/55 hover:text-white/85',
  )
  return (
    <>
      {moreOpen && (
        <div className="md:hidden fixed inset-0 z-30 bg-black/40" onClick={() => setMoreOpen(false)} data-testid="mobile-more-backdrop">
          <div className="absolute inset-x-0 bottom-[58px] mx-2 mb-2 rounded-2xl overflow-hidden shadow-2xl" style={{ background: '#1c1c1c', paddingBottom: 'env(safe-area-inset-bottom)' }}
            onClick={e => e.stopPropagation()} role="menu" aria-label="More pages" data-testid="mobile-more-menu">
            {rest.map(item => (
              <Link key={item.id} href={item.href} role="menuitem" onClick={() => setMoreOpen(false)}
                className={cn('flex items-center gap-3 px-5 py-3.5 text-[14px] border-b last:border-0', isActive(item) ? 'text-white font-semibold' : 'text-white/75')}
                style={{ borderColor: 'rgba(255,255,255,0.06)', ...(isActive(item) ? { background: 'rgba(212,32,32,0.25)' } : {}) }}>
                <span className="text-[17px] w-6 text-center">{item.icon}</span>
                <span className="flex-1">{item.label}</span>
                {!!item.badge && <span className="text-[10px] font-bold text-white px-1.5 py-px rounded-full" style={{ background: '#D42020' }}>{item.badge}</span>}
              </Link>
            ))}
          </div>
        </div>
      )}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-40 flex justify-around items-stretch border-t"
        style={{ background: '#141414', borderColor: 'rgba(255,255,255,0.07)', paddingBottom: 'env(safe-area-inset-bottom)' }}
        data-testid="mobile-tabbar"
      >
        {tabs.map(item => (
          <Link key={item.id} href={item.href} className={tabClass(isActive(item))} onClick={() => setMoreOpen(false)}>
            {isActive(item) && <ActiveBar />}
            <span className="text-[18px] leading-none">{item.icon}</span>
            <span className="leading-tight truncate max-w-[68px] text-center">{item.label}</span>
            <Badge n={item.badge} />
          </Link>
        ))}
        {overflow && (
          <button type="button" className={tabClass(restActive || moreOpen)} onClick={() => setMoreOpen(o => !o)} aria-expanded={moreOpen} aria-haspopup="menu" data-testid="mobile-more">
            {restActive && <ActiveBar />}
            <span className="text-[18px] leading-none">⋯</span>
            <span className="leading-tight">More</span>
            <Badge n={restBadge} />
          </button>
        )}
      </nav>
    </>
  )
}
