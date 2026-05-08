import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { fetchQuotes } from '@/lib/monday/quotes'
import { projectAwaitingApproval } from '@/lib/monday/helpers'
import { ApprovalsClient } from './approvals-client'
import { QuotesSkeleton } from '../quotes/quotes-skeleton'

export const dynamic = 'force-dynamic'

export default async function ApprovalsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, name, email, role, company_id')
    .eq('id', user.id)
    .single()
  if (!profile) redirect('/login')

  const isStaff = profile.role === 'pm' || profile.role === 'superadmin'

  let projectsQuery = supabase
    .from('projects')
    .select(`
      id, name, status, stage, current_stage, brand, business_unit, category,
      fast_track, contact_name, p_kick_off, next_c_review_date, est_end_date,
      current_stage_eta, est_hours_to_complete, project_email,
      fc_end_month_a, fc_end_month_b,
      c_approval_status, c_approval_files, client_submission_files, q_files,
      progress, monday_item_id, monday_state, company_id, created_at,
      sla_met, client_v0_review_start, client_v0_review_end, client_v0_approval_wd,
      fc_end_month_f, act_mtd_f, act_hrs_f, version_number, version_cat, act_hours_td,
      companies(name),
      tasks(
        id, name, status, monday_state, sort_order, created_at,
        role, task_owner, turnaround_start, turnaround_end,
        c_approval_files, c_approval_feedback, c_amend_files,
        c_approval_status, c_approval_update, c_approver
      )
    `)
    .eq('monday_state', 'active')
    .order('next_c_review_date', { ascending: true, nullsFirst: false })

  if (profile.role === 'pm') {
    projectsQuery = projectsQuery.eq('pm_id', user.id)
  } else if (!isStaff && profile.company_id) {
    projectsQuery = projectsQuery.eq('company_id', profile.company_id)
  }

  const { data: projects } = await projectsQuery

  const pendingProjects = (projects ?? [])
    .filter(projectAwaitingApproval)
    .map(p => ({
      ...p,
      tasks: (p.tasks ?? []).filter((t: any) => t.monday_state === 'active'),
    }))

  const filterEmail = isStaff ? null : (profile.email ?? user.email ?? '')

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <div className="mb-6">
        <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>
          {isStaff ? 'Across all clients' : 'Awaiting your sign-off'}
        </div>
        <h1 className="text-xl md:text-2xl font-extrabold">Approvals</h1>
        <p className="text-[13px] text-gray-400 mt-1">
          Quotes pending your decision and projects currently in an approval stage.
        </p>
      </div>

      <Suspense fallback={<QuotesSkeleton />}>
        <ApprovalsContent profile={profile} pendingProjects={pendingProjects} filterEmail={filterEmail} isStaff={isStaff} />
      </Suspense>
    </div>
  )
}

async function ApprovalsContent({ profile, pendingProjects, filterEmail, isStaff }: {
  profile: any
  pendingProjects: any[]
  filterEmail: string | null
  isStaff: boolean
}) {
  let pendingQuotes: any[] = []
  let quotesError: string | null = null
  try {
    const all = await fetchQuotes(filterEmail)
    pendingQuotes = all.filter(q => q.status === 'Initial Proposal' || q.status === 'Proposal sent')
  } catch (e: any) {
    quotesError = e?.message ?? 'Failed to load quotes from Monday'
  }
  return (
    <ApprovalsClient
      profile={profile}
      pendingProjects={pendingProjects}
      pendingQuotes={pendingQuotes}
      quotesError={quotesError}
      isStaff={isStaff}
    />
  )
}
