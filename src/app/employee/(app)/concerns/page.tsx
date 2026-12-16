import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { isHrProfile } from '@/lib/portal'
import { ConcernsClient } from './concerns-client'
import type { EmployeeConcern } from '@/types'

export const dynamic = 'force-dynamic'

const HR_TABS = ['inbox', 'all', 'my']

export default async function ConcernsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: rawTab } = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login?portal=employee')
  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  const hr = isHrProfile(profile)
  const tab = hr ? (rawTab && HR_TABS.includes(rawTab) ? rawTab : 'inbox') : 'my'

  // RLS: employees see the reports they filed; HR sees every report except
  // the ones about themselves.
  const [{ data: concerns }, { data: colleagues }, { data: staff }] = await Promise.all([
    supabase.from('employee_concerns').select('*').order('created_at', { ascending: false }),
    // "Who is this about?" picker: active colleagues (name and position only).
    // Employees can't read other profiles under RLS, so use the service role
    // and return just these columns.
    createAdminClient().from('profiles').select('id, name, job_title, department')
      .in('role', ['superadmin', 'pm', 'employee']).eq('employee_status', 'active').neq('id', user.id).order('name'),
    // HR: names for the "Assigned to" column.
    hr ? supabase.from('profiles').select('id, name').in('role', ['superadmin', 'pm', 'employee']) : Promise.resolve({ data: [] as { id: string; name: string }[] }),
  ])

  return (
    <ConcernsClient
      meId={user.id}
      isHr={hr}
      tab={tab}
      concerns={(concerns ?? []) as EmployeeConcern[]}
      colleagues={colleagues ?? []}
      staffNames={Object.fromEntries((staff ?? []).map(s => [s.id, s.name]))}
    />
  )
}
