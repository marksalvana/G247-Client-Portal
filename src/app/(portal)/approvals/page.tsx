import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { fetchQuotes } from '@/lib/monday/quotes'
import { projectAwaitingApproval } from '@/lib/monday/helpers'
import { ApprovalsClient } from './approvals-client'
import { QuotesSkeleton } from '../quotes/quotes-skeleton'

export const dynamic = 'force-dynamic'

// Auth + profile resolves synchronously so the redirect short-circuits and
// the header renders immediately. The projects query + Monday quotes fetch
// both run inside <ApprovalsContent /> wrapped in Suspense — the user sees
// the skeleton instead of a blank screen during the cold-start wait.
export default async function ApprovalsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login/client')

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, name, email, role, company_id')
    .eq('id', user.id)
    .single()
  if (!profile) redirect('/login/client')

  const isStaff = profile.role === 'pm' || profile.role === 'superadmin'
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
          <ApprovalsContent
            profile={profile}
            userId={user.id}
            userEmail={user.email ?? ''}
            filterEmail={filterEmail}
            isStaff={isStaff}
          />
        </Suspense>
      </div>
    </div>
  )
}

async function ApprovalsContent({ profile, userId, userEmail, filterEmail, isStaff }: {
  profile: any
  userId: string
  userEmail: string
  filterEmail: string | null
  isStaff: boolean
}) {
  const supabase = await createClient()

  // `*` so the page works even if migration 011 hasn't been applied yet.
  let projectsQuery = supabase
    .from('projects')
    .select(`*, companies(name), tasks(*)`)
    .eq('monday_state', 'active')
    .order('next_c_review_date', { ascending: true, nullsFirst: false })

  if (profile.role === 'pm') {
    projectsQuery = projectsQuery.eq('pm_id', userId)
  } else if (!isStaff && profile.company_id) {
    // Clients see only projects whose Monday "C. Email" matches their portal
    // email (case-insensitive). company_id scoping stays for defence-in-depth.
    const email = (profile.email ?? userEmail ?? '').trim()
    projectsQuery = projectsQuery.eq('company_id', profile.company_id)
    if (email) projectsQuery = projectsQuery.ilike('client_email', email)
  }

  // Run the supabase projects query + the Monday quotes fetch in parallel so
  // the slower one (whichever it is) defines our wait.
  const [{ data: projects }, mondayQuotesResult] = await Promise.all([
    projectsQuery,
    safeFetchQuotes(filterEmail),
  ])

  const pendingProjects = (projects ?? [])
    .filter(projectAwaitingApproval)
    .map(p => ({
      ...p,
      tasks: (p.tasks ?? []).filter((t: any) => t.monday_state === 'active'),
    }))

  return (
    <ApprovalsClient
      profile={profile}
      pendingProjects={pendingProjects}
      pendingQuotes={mondayQuotesResult.quotes}
      quotesError={mondayQuotesResult.error}
      isStaff={isStaff}
    />
  )
}

async function safeFetchQuotes(filterEmail: string | null) {
  try {
    const all = await fetchQuotes(filterEmail)
    const quotes = all.filter(q => q.status === 'Initial Proposal' || q.status === 'Proposal sent')
    return { quotes, error: null as string | null }
  } catch (e: any) {
    return { quotes: [] as any[], error: (e?.message ?? 'Failed to load quotes from Monday') as string | null }
  }
}
