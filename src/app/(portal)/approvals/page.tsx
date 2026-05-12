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

  // `*` so the page works even if migration 011 hasn't been applied yet.
  let projectsQuery = supabase
    .from('projects')
    .select(`*, companies(name), tasks(*)`)
    .eq('monday_state', 'active')
    .order('next_c_review_date', { ascending: true, nullsFirst: false })

  if (profile.role === 'pm') {
    projectsQuery = projectsQuery.eq('pm_id', user.id)
  } else if (!isStaff && profile.company_id) {
    // Clients see only projects whose Monday "C. Email" matches their portal
    // email (case-insensitive). company_id scoping stays for defence-in-depth.
    const email = (profile.email ?? user.email ?? '').trim()
    projectsQuery = projectsQuery.eq('company_id', profile.company_id)
    if (email) projectsQuery = projectsQuery.ilike('client_email', email)
  }

  const { data: projects } = await projectsQuery

  const pendingProjects = (projects ?? [])
    .filter(projectAwaitingApproval)
    .map(p => ({
      ...p,
      tasks: (p.tasks ?? []).filter((t: any) => t.monday_state === 'active'),
    }))

  const filterEmail = isStaff ? null : (profile.email ?? user.email ?? '')

  // Flex column so the header stays put and the inner master/detail row gets
  // its own constrained height — that's what lets the list AND the detail
  // panel scroll independently inside ApprovalsClient.
  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="px-4 md:px-9 pt-4 md:pt-9 pb-4 flex-none">
        <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>
          {isStaff ? 'Across all clients' : 'Awaiting your sign-off'}
        </div>
        <h1 className="text-xl md:text-2xl font-extrabold">Approvals</h1>
        <p className="text-[13px] text-gray-400 mt-1">
          Quotes pending your decision and projects currently in an approval stage.
        </p>
      </div>

      <div className="flex-1 min-h-0">
        <Suspense fallback={<div className="p-4 md:p-9"><QuotesSkeleton /></div>}>
          <ApprovalsContent profile={profile} pendingProjects={pendingProjects} filterEmail={filterEmail} isStaff={isStaff} />
        </Suspense>
      </div>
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
