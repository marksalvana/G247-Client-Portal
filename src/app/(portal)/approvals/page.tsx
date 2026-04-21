import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { ApprovalsClient } from './approvals-client'
import { isOnHoldGroup } from '@/lib/monday/helpers'

export default async function ApprovalsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (!profile) redirect('/login')

  let approvalsQuery = supabase
    .from('approvals')
    .select('*, projects(name,company_id), sites(name,url,bugherd_url), companies(name)')
    .order('created_at', { ascending: false })

  let projectsQuery = supabase
    .from('projects')
    .select('id, name, status, category, progress, due_date, company_id, companies(name)')
    .neq('monday_state', 'deleted')
    .order('due_date', { ascending: true, nullsFirst: false })

  if (profile.role === 'pm') {
    projectsQuery = projectsQuery.eq('pm_id', user.id)
  } else if (profile.company_id) {
    approvalsQuery = approvalsQuery.eq('company_id', profile.company_id)
    projectsQuery = projectsQuery.eq('company_id', profile.company_id)
  }

  const [{ data: approvals }, { data: projects }] = await Promise.all([approvalsQuery, projectsQuery])

  const onHoldProjects = (projects ?? []).filter(p => isOnHoldGroup(p.category))

  return <ApprovalsClient profile={profile} approvals={approvals ?? []} onHoldProjects={onHoldProjects} />
}
