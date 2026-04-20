'use client'

import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Avatar } from '@/components/ui/avatar'
import type { Profile } from '@/types'

const roleBadgeStyles: Record<string, string> = {
  superadmin:   'bg-green-100 text-green-700',
  pm:           'bg-blue-100 text-blue-700',
  client_admin: 'bg-purple-100 text-purple-700',
  client_user:  'bg-amber-100 text-amber-700',
}

const roleLabels: Record<string, string> = {
  superadmin:   'Super Admin',
  pm:           'Project Manager',
  client_admin: 'Client Admin',
  client_user:  'Client',
}

interface TopBarProps {
  title: string
  user: Profile
}

export function TopBar({ title, user }: TopBarProps) {
  const router = useRouter()
  const supabase = createClient()

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <div className="h-[54px] bg-white border-b border-[#e8e6e3] flex items-center px-7 justify-between flex-shrink-0 z-10">
      <div className="text-[13.5px] text-gray-400 font-medium capitalize">{title}</div>
      <div className="flex items-center gap-4">
        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wide ${roleBadgeStyles[user.role] ?? 'bg-gray-100 text-gray-500'}`}>
          {roleLabels[user.role] ?? user.role}
        </span>
        <button onClick={handleSignOut} className="text-xs text-gray-400 hover:text-gray-600 cursor-pointer">Sign out</button>
        <div className="flex items-center gap-2">
          <Avatar initials={user.avatar_initials} size="md" />
          <div className="leading-tight">
            <div className="text-[13px] font-semibold">{user.name}</div>
            <div className="text-[11px] text-gray-400">{user.email}</div>
          </div>
        </div>
      </div>
    </div>
  )
}
