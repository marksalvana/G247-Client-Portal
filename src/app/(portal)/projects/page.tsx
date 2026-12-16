import { Suspense } from 'react'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { ProjectsClient } from './projects-client'
import { ProjectsSkeleton } from './projects-skeleton'
import { isOnHoldGroup } from '@/lib/monday/helpers'

export const dynamic = 'force-dynamic'

// Auth + profile happens synchronously so the redirect short-circuits before
// the heavy projects query starts. The query itself runs inside Suspense so
// the user sees the skeleton instead of a blank page while we wait.
export default async function ProjectsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login/client')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (!profile) redirect('/login/client')

  if ((profile.role === 'client_admin' || profile.role === 'client_user') && !profile.company_id) {
    return <div className="p-10 text-gray-400">No company assigned.</div>
  }

  return (
    <Suspense fallback={<ProjectsSkeleton />}>
      <ProjectsData profile={profile} userId={user.id} userEmail={user.email ?? ''} />
    </Suspense>
  )
}

async function ProjectsData({ profile, userId, userEmail }: {
  profile: any
  userId: string
  userEmail: string
}) {
  const supabase = await createClient()

  // Use `*` so missing columns from migration 011 (if not yet applied in
  // Supabase) don't break the entire query — the page still renders, the
  // detail panel just shows "—" for the new fields until the migration runs.
  let query = supabase
    .from('projects')
    .select(`
      *,
      companies(name,logo),
      profiles:pm_id(name,avatar_initials),
      tasks(*)
    `)
    .eq('monday_state', 'active')
    .order('next_c_review_date', { ascending: true, nullsFirst: false })

  if (profile.role === 'pm') {
    query = query.eq('pm_id', userId)
  } else if (profile.role === 'client_admin' || profile.role === 'client_user') {
    // Clients see only projects whose Monday "C. Email" matches their portal
    // email (case-insensitive). company_id scoping stays for defence-in-depth.
    const email = (profile.email ?? userEmail ?? '').trim()
    query = query.eq('company_id', profile.company_id)
    if (email) query = query.ilike('client_email', email)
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
