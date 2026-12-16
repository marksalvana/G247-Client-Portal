import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { todayISO } from '@/lib/lms/shared'
import { PerformanceClient } from './performance-client'
import type { PerformanceReview, Profile } from '@/types'

export const dynamic = 'force-dynamic'

// HR Management → Performance Reviews (the HR layout guards access).
// RLS: HR reads every review except their own; "My reviews" shows their own
// shared reviews, like any employee.
export default async function PerformancePage({ searchParams }: { searchParams: Promise<{ tab?: string; new?: string }> }) {
  const { tab: rawTab, new: newFor } = await searchParams
  const tab = rawTab === 'my' ? 'my' : 'all'
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login?portal=employee')

  const [{ data: me }, { data: reviews }, { data: staff }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).single(),
    supabase.from('performance_reviews').select('*').order('review_date', { ascending: false }),
    supabase.from('profiles').select('*').in('role', ['superadmin', 'pm', 'employee']).order('name'),
  ])
  const all = (reviews ?? []) as PerformanceReview[]
  return (
    <PerformanceClient
      me={me as Profile}
      tab={tab}
      newFor={newFor ?? null}
      reviews={all.filter(r => r.employee_id !== user.id)}
      myReviews={all.filter(r => r.employee_id === user.id)}
      staff={(staff ?? []) as Profile[]}
      today={todayISO()}
    />
  )
}
