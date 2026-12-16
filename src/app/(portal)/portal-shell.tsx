'use client'

import { Sidebar } from '@/components/layout/sidebar'
import { TopBar } from '@/components/layout/topbar'
import { MobileTabBar } from '@/components/layout/mobile-tabbar'
import { usePathname } from 'next/navigation'
import type { Profile, Company } from '@/types'

function getNavItems(profile: Profile, company: Company | null) {
  if (profile.role === 'superadmin') {
    return [
      { id: 'dashboard', label: 'Overview',      icon: '⊞', href: '/dashboard' },
      { id: 'companies', label: 'Companies',      icon: '◈', href: '/admin/companies' },
      { id: 'users',     label: 'Users',          icon: '◉', href: '/admin/users' },
      { id: 'sites',     label: 'BugHerd Sites',  icon: '⬡', href: '/admin/sites' },
      { id: 'requests',  label: 'Requests',        icon: '⊕', href: '/requests' },
      { id: 'quotes',    label: 'Quotes',           icon: '◎', href: '/quotes' },
    ]
  }

  if (profile.role === 'pm') {
    return [
      { id: 'dashboard', label: 'My Dashboard',  icon: '⊞', href: '/dashboard' },
      { id: 'projects',  label: 'My Projects',   icon: '◈', href: '/projects' },
      { id: 'sites',     label: 'BugHerd Sites', icon: '⬡', href: '/sites' },
      { id: 'requests',  label: 'Requests',       icon: '⊕', href: '/requests' },
      { id: 'quotes',    label: 'Quotes',         icon: '◎', href: '/quotes' },
    ]
  }

  return [
    { id: 'dashboard', label: 'Dashboard',       icon: '⊞', href: '/dashboard' },
    { id: 'projects',  label: 'Projects',         icon: '◈', href: '/projects' },
    { id: 'requests',  label: 'New Request',       icon: '⊕', href: '/requests' },
    { id: 'quotes',    label: 'Quotes',            icon: '◎', href: '/quotes' },
    { id: 'approvals', label: 'Approvals',         icon: '◷', href: '/approvals' },
    { id: 'sites',     label: 'Website Changes',   icon: '⬡', href: '/sites' },
  ]
}

const pageTitles: Record<string, string> = {
  '/dashboard':        'Dashboard',
  '/projects':         'Projects',
  '/quotes':           'Quotes & Estimates',
  '/approvals':        'Approvals',
  '/sites':            'Website Changes',
  '/requests':         'Requests',
  '/admin/companies':  'Client Companies',
  '/admin/users':      'Users',
  '/admin/sites':      'BugHerd Sites',
}

export function PortalShell({ profile, company, children }: {
  profile: Profile
  company: Company | null
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const navItems = getNavItems(profile, company)
  const title = pageTitles[pathname] ?? 'Portal'

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: '#f2f1ef' }}>
      <Sidebar
        navItems={navItems}
        user={profile}
        company={company}
        switchLink={profile.role === 'superadmin' || profile.role === 'pm' ? { href: '/employee', label: 'Employee Portal' } : null}
      />
      <div className="flex-1 flex flex-col overflow-hidden">
        <TopBar title={title} user={profile} company={company} />
        <main className="flex-1 overflow-hidden pb-[64px] md:pb-0">
          {children}
        </main>
      </div>
      <MobileTabBar navItems={navItems} />
    </div>
  )
}
