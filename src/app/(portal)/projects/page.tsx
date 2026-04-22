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
    .select('*, companies(name,logo), profiles:pm_id(name,avatar_initials), tasks(id,name,status,due_date,assignee_id,monday_state,sort_order,created_at,task_comments(id,text,created_at,profiles:user_id(name,avatar_initials)))')
    .neq('monday_state', 'deleted')
    .order('created_at', { ascending: false })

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
      tasks: (p.tasks ?? []).filter((t: any) => t.monday_state !== 'deleted'),
    }))

  return <ProjectsClient profile={profile} projects={filtered} />
}
