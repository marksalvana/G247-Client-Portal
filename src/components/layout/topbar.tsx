'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Avatar } from '@/components/ui/avatar'
import type { Profile, Company } from '@/types'

const roleBadgeStyles: Record<string, string> = {
  superadmin:   'bg-green-100 text-green-700',
  pm:           'bg-blue-100 text-blue-700',
  client_admin: 'bg-purple-100 text-purple-700',
  client_user:  'bg-amber-100 text-amber-700',
  employee:     'bg-sky-100 text-sky-700',
}

const roleLabels: Record<string, string> = {
  superadmin:   'Super Admin',
  pm:           'Project Manager',
  client_admin: 'Client Admin',
  client_user:  'Client',
  employee:     'Employee',
}

interface TopBarProps {
  title: string
  user: Profile
  company?: Company | null
}

export function TopBar({ title, user, company }: TopBarProps) {
  const router = useRouter()
  const supabase = createClient()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false)
    }
    if (menuOpen) document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [menuOpen])

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push('/')
    router.refresh()
  }

  return (
    <div className="h-[54px] bg-white border-b border-[#e8e6e3] flex items-center px-4 md:px-7 justify-between flex-shrink-0 z-10 gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        {/* Compact company chip on mobile (sidebar is hidden) */}
        {company && (
          <div className="md:hidden flex items-center gap-2 min-w-0">
            <Avatar initials={company.logo} size="sm" color="#D42020" />
            <span className="text-[13px] font-bold truncate max-w-[140px]">{company.name}</span>
          </div>
        )}
        <div className="hidden md:block text-[13.5px] text-gray-400 font-medium capitalize truncate">{title}</div>
      </div>

      <div className="flex items-center gap-3 md:gap-4">
        <span className={`hidden md:inline-flex text-[11px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wide ${roleBadgeStyles[user.role] ?? 'bg-gray-100 text-gray-500'}`}>
          {roleLabels[user.role] ?? user.role}{user.is_hr && user.role !== 'superadmin' ? ' · HR' : ''}
        </span>
        <button onClick={handleSignOut} className="hidden md:inline-block text-xs text-gray-400 hover:text-gray-600 cursor-pointer">Sign out</button>

        {/* Desktop user block */}
        <div className="hidden md:flex items-center gap-2">
          <Avatar initials={user.avatar_initials} size="md" />
          <div className="leading-tight">
            <div className="text-[13px] font-semibold">{user.name}</div>
            <div className="text-[11px] text-gray-400">{user.email}</div>
          </div>
        </div>

        {/* Mobile avatar tap → small menu (role + sign out) */}
        <div className="md:hidden relative" ref={menuRef}>
          <button onClick={() => setMenuOpen(v => !v)} aria-label="Open account menu" className="cursor-pointer">
            <Avatar initials={user.avatar_initials} size="md" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 mt-2 w-56 bg-white border border-[#e8e6e3] rounded-xl shadow-lg p-3 z-40">
              <div className="text-[13px] font-bold truncate">{user.name}</div>
              <div className="text-[11.5px] text-gray-400 truncate mb-2">{user.email}</div>
              <span className={`inline-flex text-[10.5px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide mb-2 ${roleBadgeStyles[user.role] ?? 'bg-gray-100 text-gray-500'}`}>
                {roleLabels[user.role] ?? user.role}{user.is_hr && user.role !== 'superadmin' ? ' · HR' : ''}
              </span>
              <button onClick={handleSignOut}
                className="w-full mt-1 text-left text-[13px] font-semibold py-2 px-2 rounded-lg hover:bg-[#faf9f8]"
                style={{ color: '#D42020' }}>
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
