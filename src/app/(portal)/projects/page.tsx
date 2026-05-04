import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { ProjectsClient } from './projects-client'
import { isOnHoldGroup } from '@/lib/monday/helpers'

export default async function ProjectsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (!profile) redirect('/login')

  let query = supabase
    .from('projects')
    .select(`
      id, name, status, stage, current_stage, brand, business_unit, category,
      fast_track, contact_name, p_kick_off, next_c_review_date, est_end_date,
      current_stage_eta, est_hours_to_complete, project_email,
      fc_end_month_a, fc_end_month_b,
      c_approval_status, c_approval_files, client_submission_files, q_files,
      progress, monday_item_id, monday_state, company_id, created_at,
      companies(name,logo),
      profiles:pm_id(name,avatar_initials),
      tasks(id, status, monday_state, sort_order, created_at)
    `)
    .eq('monday_state', 'active')
    .order('next_c_review_date', { ascending: true, nullsFirst: false })

  if (profile.role === 'pm') {
    query = query.eq('pm_id', user.id)
  } else if (profile.role === 'client_admin' || profile.role === 'client_user') {
    if (!profile.company_id) return <div className="p-10 text-gray-400">No company assigned.</div>
    query = query.eq('company_id', profile.company_id)
  }

  const { data: projects } = await query

  const filtered = (projects ?? [])
    .filter(p => !isOnHoldGroup(p.category))
    .map(p => ({
      ...p,
      tasks: (p.tasks ?? []).filter((t: any) => t.monday_state === 'active'),
    }))

  return <ProjectsClient profile={profile} projects={filtered} />
}
