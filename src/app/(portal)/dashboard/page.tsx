import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { fetchQuotes } from '@/lib/monday/quotes'
import { projectAwaitingApproval } from '@/lib/monday/helpers'
import { AdminDashboard } from './admin-dashboard'
import { PMDashboard } from './pm-dashboard'
import { ClientDashboard } from './client-dashboard'
import { DashboardSkeleton } from './dashboard-skeleton'

export const dynamic = 'force-dynamic'

const isPendingQuoteStage = (status: string) =>
  status === 'Initial Proposal' || status === 'Proposal sent'

// fetchQuotes can throw if Monday is unreachable — never let that block the
// dashboard. On failure we just show 0 for the affected counter.
async function safeFetchQuotes(filterEmail: string | null) {
  try { return await fetchQuotes(filterEmail) } catch { return [] }
}

// Auth + profile happens here so the redirect short-circuits cleanly. The
// heavy data fetches happen inside <DashboardData /> wrapped in Suspense
// so the user sees the skeleton instead of a blank page while we wait.
export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login/client')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (!profile) redirect('/login/client')

  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardData profile={profile} userId={user.id} userEmail={user.email ?? ''} />
    </Suspense>
  )
}

async function DashboardData({ profile, userId, userEmail }: {
  profile: any
  userId: string
  userEmail: string
}) {
  const supabase = await createClient()

  if (profile.role === 'superadmin') {
    const [{ data: companies }, { data: projects }, mondayQuotes, { data: requests }] = await Promise.all([
      supabase.from('companies').select('*').order('created_at'),
      supabase.from('projects').select('id, company_id, name, status, monday_state, act_mtd_hrs, fc_end_month_b, run_rate_forecast').eq('monday_state', 'active'),
      safeFetchQuotes(null),
      supabase.from('requests').select('*, profiles:user_id(name), companies(name)').order('created_at', { ascending: false }),
    ])
    const pendingQuotesCount = mondayQuotes.filter(q => isPendingQuoteStage(q.status)).length
    return <AdminDashboard
      companies={companies ?? []}
      projects={projects ?? []}
      requests={requests ?? []}
      pendingQuotesCount={pendingQuotesCount}
    />
  }

  if (profile.role === 'pm') {
    const [{ data: myProjects }, { data: approvals }, { data: requests }, { data: companyPms }] = await Promise.all([
      supabase.from('projects')
        .select('*, companies(name,logo), tasks(status)')
        .eq('pm_id', userId)
        .eq('monday_state', 'active')
        .order('created_at', { ascending: false }),
      supabase.from('approvals').select('*, projects(company_id,name)').eq('status', 'Pending'),
      supabase.from('requests').select('*, companies(name)').order('created_at', { ascending: false }),
      supabase.from('company_pms').select('company_id, companies(*)').eq('user_id', userId),
    ])
    return <PMDashboard profile={profile} projects={myProjects ?? []} approvals={approvals ?? []} requests={requests ?? []} companyPms={companyPms ?? []} />
  }

  // Client
  if (!profile.company_id) {
    return <div className="p-10 text-gray-400">No company assigned. Contact your administrator.</div>
  }

  const filterEmail = (profile.email ?? userEmail ?? '').trim()
  // Clients only see projects whose Monday "C. Email" matches their portal
  // email — same gate that's enforced on /projects and /approvals.
  let clientProjectsQuery = supabase.from('projects')
    .select(`*, tasks(*)`)
    .eq('company_id', profile.company_id)
    .eq('monday_state', 'active')
    .order('created_at', { ascending: false })
  if (filterEmail) clientProjectsQuery = clientProjectsQuery.ilike('client_email', filterEmail)

  // Company-wide retainer roll-up: every active project for this company
  // regardless of who owns it. Drives the retainer report which iNova has
  // confirmed should be visible to every user under the company.
  const retainerProjectsQuery = supabase.from('projects')
    .select('act_mtd_hrs, fc_end_month_b, run_rate_forecast, monday_state')
    .eq('company_id', profile.company_id)
    .eq('monday_state', 'active')

  const [
    { data: projects },
    { data: quotes },
    { data: approvals },
    { data: company },
    mondayQuotes,
    { data: retainerProjects },
  ] = await Promise.all([
    clientProjectsQuery,
    supabase.from('quotes').select('*').eq('company_id', profile.company_id).order('issued_date', { ascending: false }),
    supabase.from('approvals').select('*').eq('company_id', profile.company_id).order('created_at', { ascending: false }),
    supabase.from('companies').select('*, sites(*)').eq('id', profile.company_id).single(),
    safeFetchQuotes(filterEmail),
    retainerProjectsQuery,
  ])

  // Pending counts mirror what /quotes and /approvals show for this client.
  const pendingQuotesCount   = mondayQuotes.filter(q => isPendingQuoteStage(q.status)).length
  const pendingProjectsCount = (projects ?? []).filter(projectAwaitingApproval).length
  const pendingApprovalsCount = pendingQuotesCount + pendingProjectsCount

  return <ClientDashboard
    profile={profile}
    company={company}
    projects={projects ?? []}
    retainerProjects={retainerProjects ?? []}
    quotes={quotes ?? []}
    approvals={approvals ?? []}
    pendingQuotesCount={pendingQuotesCount}
    pendingApprovalsCount={pendingApprovalsCount}
  />
}
