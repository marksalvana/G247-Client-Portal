'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { SETTINGS_SECTIONS } from '@/lib/settings'

export function SettingsNav() {
  const pathname = usePathname()
  const current = SETTINGS_SECTIONS.find(s => pathname === s.href || pathname.startsWith(s.href + '/'))
  return (
    <div className="mb-5">
      <div className="flex gap-2 flex-wrap" role="tablist" aria-label="Settings sections">
        {SETTINGS_SECTIONS.map(s => {
          const on = s === current
          return (
            <Link key={s.id} href={s.href} role="tab" aria-selected={on} data-testid={`settings-tab-${s.id}`}
              className="px-4 py-1.5 rounded-full text-[13px] font-semibold border no-underline"
              style={on ? { background: '#D42020', color: 'white', borderColor: '#D42020' } : { background: 'white', color: '#374151', borderColor: '#e8e6e3' }}>
              {s.label}
            </Link>
          )
        })}
      </div>
      {current && <p className="text-[12.5px] text-gray-500 mt-2.5">{current.description}</p>}
    </div>
  )
}
