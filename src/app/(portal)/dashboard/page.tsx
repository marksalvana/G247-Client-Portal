import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { AdminDashboard } from './admin-dashboard'
import { PMDashboard } from './pm-dashboard'
import { ClientDashboard } from './client-dashboard'

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (!profile) redirect('/login')

  if (profile.role === 'superadmin') {
    const [{ data: companies }, { data: projects }, { data: quotes }, { data: requests }] = await Promise.all([
      supabase.from('companies').select('*').order('created_at'),
      supabase.from('projects').select('id, company_id, name, status, monday_state, act_mtd_hrs, fc_to_come_hrs').eq('monday_state', 'active'),
      supabase.from('quotes').select('*'),
      supabase.from('requests').select('*, profiles:user_id(name), companies(name)').order('created_at', { ascending: false }),
    ])
    return <AdminDashboard companies={companies ?? []} projects={projects ?? []} quotes={quotes ?? []} requests={requests ?? []} />
  }

  if (profile.role === 'pm') {
    const [{ data: myProjects }, { data: approvals }, { data: requests }, { data: companyPms }] = await Promise.all([
      supabase.from('projects')
        .select('*, companies(name,logo), tasks(status)')
        .eq('pm_id', user.id)
        .eq('monday_state', 'active')
        .order('created_at', { ascending: false }),
      supabase.from('approvals').select('*, projects(company_id,name)').eq('status', 'Pending'),
      supabase.from('requests').select('*, companies(name)').order('created_at', { ascending: false }),
      supabase.from('company_pms').select('company_id, companies(*)').eq('user_id', user.id),
    ])
    return <PMDashboard profile={profile} projects={myProjects ?? []} approvals={approvals ?? []} requests={requests ?? []} companyPms={companyPms ?? []} />
  }

  // Client
  if (!profile.company_id) {
    return <div className="p-10 text-gray-400">No company assigned. Contact your administrator.</div>
  }

  const [{ data: projects }, { data: quotes }, { data: approvals }, { data: company }] = await Promise.all([
    supabase.from('projects')
      .select('*, tasks(id, name, status, monday_state, sort_order, created_at)')
      .eq('company_id', profile.company_id)
      .eq('monday_state', 'active')
      .order('created_at', { ascending: false }),
    supabase.from('quotes').select('*').eq('company_id', profile.company_id).order('issued_date', { ascending: false }),
    supabase.from('approvals').select('*').eq('company_id', profile.company_id).order('created_at', { ascending: false }),
    supabase.from('companies').select('*, sites(*)').eq('id', profile.company_id).single(),
  ])

  return <ClientDashboard profile={profile} company={company} projects={projects ?? []} quotes={quotes ?? []} approvals={approvals ?? []} />
}
