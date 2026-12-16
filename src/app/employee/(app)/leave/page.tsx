import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { ensureBalances, isHrProfile } from '@/lib/leave/server'
import { holidaysHref } from '@/lib/settings'
import { LeaveClient } from './leave-client'
import type { LeaveBalance, LeaveRequest, Profile } from '@/types'

export const dynamic = 'force-dynamic'

const HR_TABS = ['approvals', 'all', 'credits']

export default async function LeavePage({ searchParams }: { searchParams: Promise<{ tab?: string; country?: string }> }) {
  const { tab: rawTab, country } = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login?portal=employee')
  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  const hr = isHrProfile(profile)
  // Public holidays moved to Company Settings; keep old links working.
  if (rawTab === 'holidays' && hr) redirect(holidaysHref(typeof country === 'string' ? country.toUpperCase() : null))
  const tab = rawTab && (rawTab === 'my' || (hr && HR_TABS.includes(rawTab))) ? rawTab : (hr ? 'approvals' : 'my')
  const year = new Date().getFullYear()

  // Make sure this year's credits exist (pro-rata for new starters).
  const admin = createAdminClient()
  let employees: Profile[] = []
  if (hr) {
    const { data } = await supabase.from('profiles').select('*').in('role', ['superadmin', 'pm', 'employee']).order('name')
    employees = data ?? []
    await ensureBalances(admin, employees.map(e => e.id), year)
  } else {
    await ensureBalances(admin, [user.id], year)
  }

  // Only the viewer's own country's public holidays count towards their leave
  // (none if HR hasn't set a country). HR manages them in Company Settings.
  const holidayQuery = supabase.from('public_holidays').select('*').eq('country_code', profile?.country_code ?? '')
    .gte('date', `${year}-01-01`).lte('date', `${year + 1}-12-31`).order('date')

  // RLS: employees see their own rows; HR sees everyone's.
  const [{ data: types }, { data: balances }, { data: requests }, { data: holidays }] = await Promise.all([
    supabase.from('leave_types').select('*').eq('is_active', true).order('sort_order'),
    supabase.from('leave_balances').select('*').eq('year', year),
    supabase.from('leave_requests').select('*').order('start_date', { ascending: false }),
    holidayQuery,
  ])

  return (
    <LeaveClient
      me={profile!}
      isHr={hr}
      tab={tab}
      year={year}
      types={types ?? []}
      balances={(balances ?? []) as LeaveBalance[]}
      requests={(requests ?? []) as LeaveRequest[]}
      holidays={holidays ?? []}
      employees={employees}
    />
  )
}
