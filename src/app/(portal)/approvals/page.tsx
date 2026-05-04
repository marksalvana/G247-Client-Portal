import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { ApprovalsClient } from './approvals-client'
import { isPendingApproval } from '@/lib/monday/helpers'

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
    .select(`
      id, name, status, stage, current_stage, brand, business_unit, category,
      fast_track, contact_name, p_kick_off, next_c_review_date, est_end_date,
      current_stage_eta, est_hours_to_complete, project_email,
      fc_end_month_a, fc_end_month_b,
      c_approval_status, c_approval_files, client_submission_files, q_files,
      progress, monday_item_id, monday_state, company_id, created_at,
      companies(name),
      tasks(id, status, monday_state)
    `)
    .eq('monday_state', 'active')
    .order('next_c_review_date', { ascending: true, nullsFirst: false })

  if (profile.role === 'pm') {
    projectsQuery = projectsQuery.eq('pm_id', user.id)
  } else if (profile.company_id) {
    approvalsQuery = approvalsQuery.eq('company_id', profile.company_id)
    projectsQuery = projectsQuery.eq('company_id', profile.company_id)
  }

  const [{ data: approvals }, { data: projects }] = await Promise.all([approvalsQuery, projectsQuery])

  // Surface only projects whose C. Approval Status is currently pending.
  const pendingProjects = (projects ?? [])
    .filter(p => isPendingApproval(p.c_approval_status))
    .map(p => ({
      ...p,
      tasks: (p.tasks ?? []).filter((t: any) => t.monday_state === 'active'),
    }))

  return (
    <ApprovalsClient
      profile={profile}
      pendingProjects={pendingProjects}
      legacyApprovals={approvals ?? []}
    />
  )
}
