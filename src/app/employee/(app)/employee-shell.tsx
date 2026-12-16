'use client'

import { usePathname } from 'next/navigation'
import { Sidebar } from '@/components/layout/sidebar'
import { TopBar } from '@/components/layout/topbar'
import { MobileTabBar } from '@/components/layout/mobile-tabbar'
import type { Profile } from '@/types'
import { isHrProfile } from '@/lib/portal'

function navItems(profile: Profile, pendingLeave: number, pendingReviews: number, newConcerns: number, reviewsToAck: number) {
  const items: { id: string; label: string; icon: string; href: string; group?: string; badge?: number }[] = [
    { id: 'dashboard', label: 'Dashboard',        icon: '⊞', href: '/employee' },
    { id: 'trainings', label: 'My Trainings',     icon: '◆', href: '/employee/trainings', group: 'Onboarding' },
  ]
  if (isHrProfile(profile)) {
    items.push(
      { id: 'records', label: 'Employee Records', icon: '▦', href: '/employee/hr/employees', group: 'HR Management' },
      { id: 'leave',   label: 'Leave Management', icon: '◷', href: '/employee/leave',        group: 'HR Management', badge: pendingLeave },
      { id: 'concerns', label: 'Employee Concerns', icon: '⚑', href: '/employee/concerns',   group: 'HR Management', badge: newConcerns },
      { id: 'announcements', label: 'Announcements', icon: '◈', href: '/employee/hr/announcements', group: 'HR Management' },
      { id: 'performance', label: 'Performance Reviews', icon: '★', href: '/employee/hr/performance', group: 'HR Management', badge: reviewsToAck },
      { id: 'settings', label: 'Company Settings', icon: '⚙', href: '/employee/hr/settings', group: 'HR Management' },
      { id: 'courses', label: 'Manage Trainings',  icon: '▤', href: '/employee/admin/courses', group: 'Training Management' },
      { id: 'people',  label: 'Training Progress', icon: '◉', href: '/employee/admin/people',  group: 'Training Management' },
      { id: 'reviews', label: 'Quiz Reviews',      icon: '✎', href: '/employee/admin/reviews', group: 'Training Management', badge: pendingReviews },
    )
  } else {
    items.push(
      { id: 'leave',    label: 'My Leave',         icon: '◷', href: '/employee/leave',    group: 'Time off' },
      { id: 'performance', label: 'My Reviews',      icon: '★', href: '/employee/performance', group: 'Performance', badge: reviewsToAck },
      { id: 'concerns', label: 'Report a Concern', icon: '⚑', href: '/employee/concerns', group: 'Support' },
    )
  }
  // For everyone: weekly planning, then the company-wide board. Kept last so
  // the mobile tab bar (first four items + "More") keeps each role's shortcuts.
  items.push(
    { id: 'initiatives', label: 'My Initiatives', icon: '◎', href: '/employee/initiatives', group: 'Planning' },
    { id: 'initiative-reviews', label: 'Review Initiatives', icon: '⊙', href: '/employee/initiative-reviews', group: 'Planning' },
    { id: 'discussions', label: 'Discussion Board', icon: '✉', href: '/employee/discussions', group: 'Community' },
  )
  return items
}

function titleFor(pathname: string, hr: boolean) {
  if (pathname === '/employee') return 'Dashboard'
  if (pathname.startsWith('/employee/trainings/')) return 'Onboarding · Training'
  if (pathname.startsWith('/employee/trainings')) return 'Onboarding · My Trainings'
  if (pathname.startsWith('/employee/leave')) return hr ? 'HR Management · Leave Management' : 'Time off · My Leave'
  if (pathname.startsWith('/employee/hr/employees')) return 'HR Management · Employee Records'
  if (pathname.startsWith('/employee/hr/announcements')) return 'HR Management · Announcements'
  if (pathname.startsWith('/employee/hr/settings')) return 'HR Management · Company Settings'
  if (pathname.startsWith('/employee/discussions')) return 'Community · Discussion Board'
  if (pathname.startsWith('/employee/initiatives')) return 'Planning · My Initiatives'
  if (pathname.startsWith('/employee/initiative-reviews')) return 'Planning · Review Initiatives'
  if (pathname.startsWith('/employee/hr/performance')) return 'HR Management · Performance Reviews'
  if (pathname.startsWith('/employee/performance')) return hr ? 'HR Management · My Reviews' : 'Performance · My Reviews'
  if (pathname.startsWith('/employee/concerns')) return hr ? 'HR Management · Employee Concerns' : 'Support · Report a Concern'
  if (pathname.startsWith('/employee/admin/people')) return 'Training Management · Training Progress'
  if (pathname.startsWith('/employee/admin/courses')) return 'Training Management · Manage Trainings'
  if (pathname.startsWith('/employee/admin/reviews')) return 'Training Management · Quiz Reviews'
  return 'Employee Portal'
}

export function EmployeeShell({ profile, pendingLeave = 0, pendingReviews = 0, newConcerns = 0, reviewsToAck = 0, children }: {
  profile: Profile; pendingLeave?: number; pendingReviews?: number; newConcerns?: number; reviewsToAck?: number; children: React.ReactNode
}) {
  const pathname = usePathname()
  const items = navItems(profile, pendingLeave, pendingReviews, newConcerns, reviewsToAck)
  const isStaff = profile.role === 'superadmin' || profile.role === 'pm'

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: '#f2f1ef' }}>
      <Sidebar
        navItems={items}
        user={profile}
        company={null}
        portalLabel="Employee Portal"
        homeHref="/employee"
        switchLink={isStaff ? { href: '/dashboard', label: 'Client Portal' } : null}
      />
      <div className="flex-1 flex flex-col overflow-hidden">
        <TopBar title={titleFor(pathname, isHrProfile(profile))} user={profile} company={null} />
        <main className="flex-1 overflow-hidden pb-[64px] md:pb-0">{children}</main>
      </div>
      <MobileTabBar navItems={items} homeHref="/employee" />
    </div>
  )
}
