'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { Avatar } from '@/components/ui/avatar'
import type { Profile, Company } from '@/types'

interface NavItem {
  id: string
  label: string
  icon: string
  href: string
  badge?: number
}

interface SidebarProps {
  navItems: NavItem[]
  user: Profile
  company: Company | null
}

export function Sidebar({ navItems, user, company }: SidebarProps) {
  const pathname = usePathname()

  return (
    <div className="hidden md:flex w-56 flex-shrink-0 flex-col overflow-hidden" style={{ background: '#141414', borderRight: '1px solid rgba(255,255,255,0.06)' }}>
      {/* Logo */}
      <div className="px-5 py-5 border-b" style={{ borderColor: 'rgba(255,255,255,0.07)' }}>
        <div className="relative h-7 w-32">
          <Image src="/g247-logo.png" alt="Group 24/7" fill className="object-contain object-left brightness-0 invert" />
        </div>
        <div className="text-[10px] mt-1" style={{ color: 'rgba(255,255,255,0.28)', letterSpacing: '1.5px', textTransform: 'uppercase', fontWeight: 600 }}>
          Client Portal
        </div>
      </div>

      {/* Company chip */}
      {company && (
        <div className="px-5 py-3 border-b flex items-center gap-2.5" style={{ borderColor: 'rgba(255,255,255,0.07)' }}>
          <Avatar initials={company.logo} size="sm" color="#D42020" />
          <div className="overflow-hidden">
            <div className="text-[12.5px] font-semibold truncate" style={{ color: 'rgba(255,255,255,0.85)' }}>{company.name}</div>
            <div className="text-[10.5px]" style={{ color: 'rgba(255,255,255,0.35)' }}>{company.industry}</div>
          </div>
        </div>
      )}

      {/* Nav */}
      <nav className="flex-1 px-2 py-2.5 flex flex-col gap-0.5 overflow-y-auto">
        {navItems.map(item => {
          const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href))
          return (
            <Link
              key={item.id}
              href={item.href}
              className={cn(
                'flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13.5px] transition-all',
                isActive
                  ? 'font-semibold text-white'
                  : 'text-white/50 hover:bg-white/[0.07] hover:text-white/85'
              )}
              style={isActive ? { background: '#D42020' } : {}}
            >
              <span className="text-base flex-shrink-0">{item.icon}</span>
              <span className="flex-1">{item.label}</span>
              {item.badge && item.badge > 0 && !isActive && (
                <span className="text-[10px] font-bold text-white px-1.5 py-px rounded-full" style={{ background: '#D42020' }}>
                  {item.badge}
                </span>
              )}
            </Link>
          )
        })}
      </nav>

      {/* Footer */}
      <div className="px-2 pb-4 border-t" style={{ borderColor: 'rgba(255,255,255,0.07)', paddingTop: 10 }}>
        <div className="px-3 text-[10.5px]" style={{ color: 'rgba(255,255,255,0.2)' }}>© 2026 Group 24/7 Worldwide</div>
      </div>
    </div>
  )
}
