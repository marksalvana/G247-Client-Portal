import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { SitesClient } from './sites-client'

export default async function SitesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login/client')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (!profile) redirect('/login/client')

  // RLS on sites already restricts to: superadmin | pm | company member.
  // We add an extra pm scope below so PMs only see companies they're actually assigned to.
  let query = supabase
    .from('sites')
    .select('*, companies(name, logo)')
    .order('created_at')

  if (profile.role === 'pm') {
    const { data: assigned } = await supabase
      .from('company_pms')
      .select('company_id')
      .eq('user_id', user.id)
    const companyIds = (assigned ?? []).map(a => a.company_id)
    if (companyIds.length === 0) {
      return (
        <div className="p-9 overflow-y-auto h-full">
          <h1 className="text-2xl font-extrabold mb-3">BugHerd Sites</h1>
          <div className="text-[13px] text-gray-400">No companies assigned to you yet.</div>
        </div>
      )
    }
    query = query.in('company_id', companyIds)
  } else if (profile.role !== 'superadmin') {
    if (!profile.company_id) return <div className="p-10 text-gray-400">No company assigned.</div>
    query = query.eq('company_id', profile.company_id)
  }

  const { data: sites } = await query

  return <SitesClient profile={profile} sites={sites ?? []} />
}
