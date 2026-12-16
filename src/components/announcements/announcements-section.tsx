'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Card } from '@/components/ui/card'
import { When } from '@/components/ui/when'
import { ANNOUNCEMENTS_EXPANDED_COOKIE } from '@/lib/announcements/shared'
import type { Announcement } from '@/types'
import { AnnouncementCard } from './announcement-card'

// Dashboard "Announcements" section. Collapsed by default: one line per
// announcement (title, Important / New tags, date). "Expand" shows the full
// cards and is remembered in a cookie, so the server renders it expanded next
// time; collapsing again goes back to the default.
export function AnnouncementsSection({ announcements, initialExpanded, newIds, manageHref }: {
  announcements: Announcement[]; initialExpanded: boolean; newIds: string[]; manageHref: string | null
}) {
  const [collapsed, setCollapsed] = useState(!initialExpanded)
  const isNew = new Set(newIds)
  const toggle = () => {
    const next = !collapsed
    setCollapsed(next)
    document.cookie = next
      ? `${ANNOUNCEMENTS_EXPANDED_COOKIE}=; path=/; max-age=0; samesite=lax`
      : `${ANNOUNCEMENTS_EXPANDED_COOKIE}=1; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`
  }

  return (
    <section className="mb-7" data-testid="dashboard-announcements" data-collapsed={collapsed}>
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 className="text-[13px] font-bold uppercase tracking-[1px] text-gray-500 flex items-center gap-2">
          Announcements
          {collapsed && <span className="text-[11px] font-bold px-1.5 py-px rounded-full normal-case tracking-normal" style={{ background: '#e8e6e3', color: '#4b5563' }}>{announcements.length}</span>}
        </h2>
        <div className="flex items-center gap-4">
          {manageHref && <Link href={manageHref} className="text-[12.5px] font-semibold" style={{ color: '#D42020' }}>Manage announcements →</Link>}
          <button type="button" onClick={toggle} aria-expanded={!collapsed} aria-controls="dashboard-announcements-list" data-testid="announcements-toggle"
            className="text-[12.5px] font-semibold text-gray-500 hover:text-gray-800 cursor-pointer inline-flex items-center gap-1">
            {collapsed ? 'Expand' : 'Collapse'} <span aria-hidden className="text-[10px]">{collapsed ? '▼' : '▲'}</span>
          </button>
        </div>
      </div>
      <div id="dashboard-announcements-list">
        {collapsed ? (
          <Card className="!p-0 overflow-hidden">
            {announcements.map(a => (
              <button key={a.id} type="button" onClick={toggle} title="Show announcements" data-testid="announcement-compact"
                className="w-full flex items-center gap-3 px-4 py-2.5 border-b border-[#f0eeed] last:border-0 text-left hover:bg-[#faf9f8] cursor-pointer">
                <span className="w-1 self-stretch rounded-full flex-shrink-0" style={{ background: a.important ? '#D42020' : '#2563eb' }} aria-hidden />
                {a.important && <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-px rounded-full flex-shrink-0" style={{ background: '#fee2e2', color: '#b91c1c' }}>Important</span>}
                {isNew.has(a.id) && <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-px rounded-full flex-shrink-0" style={{ background: '#dbeafe', color: '#1d4ed8' }} data-testid="announcement-new">New</span>}
                <span className="flex-1 min-w-0 truncate text-[13.5px] font-semibold" data-testid="announcement-compact-title">{a.title}</span>
                <span className="text-[11.5px] text-gray-400 flex-shrink-0 hidden sm:inline"><When iso={a.starts_at} dateOnly /></span>
              </button>
            ))}
          </Card>
        ) : (
          <div className="flex flex-col gap-3">
            {announcements.map(a => <AnnouncementCard key={a.id} a={a} />)}
          </div>
        )}
      </div>
    </section>
  )
}
