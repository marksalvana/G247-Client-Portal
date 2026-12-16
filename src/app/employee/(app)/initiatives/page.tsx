import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { isUuid, rollOver, staffDirectory } from '@/lib/initiatives/server'
import { loadPlan } from '@/lib/initiatives/plan'
import { currentWeek, REVIEWS_PATH, type Person } from '@/lib/initiatives/shared'
import { InitiativesClient } from './initiatives-client'
import type { Profile } from '@/types'

export const dynamic = 'force-dynamic'

// Planning → My Initiatives: your initiatives for this week and next week's
// targets, what you completed in the last month, and the subscribers who can
// review them. (No past-week view: done ones are in the completed log and
// unfinished ones move to next week automatically.)
export default async function MyInitiativesPage({ searchParams }: {
  searchParams: Promise<{ tab?: string; week?: string; user?: string }>
}) {
  const sp = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login?portal=employee')
  // Old links: someone else's plan (?user=) and the team tab now live under Review Initiatives.
  if (sp.user && isUuid(sp.user) && sp.user !== user.id) redirect(`${REVIEWS_PATH}?as=${sp.user}`)
  if (sp.tab === 'team') redirect(REVIEWS_PATH)

  const { data: me } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  const admin = createAdminClient()
  const thisWeek = currentWeek()

  // Carry unfinished tasks from past weeks into this week before showing anything.
  await rollOver(admin, [user.id])
  const [plan, { data: subs }, directory] = await Promise.all([
    loadPlan(supabase, user.id, thisWeek),
    supabase.from('initiative_subscribers').select('subscriber_id, created_at').eq('owner_id', user.id).order('created_at'),
    staffDirectory(admin, user.id),
  ])
  const ids = (subs ?? []).map(s => s.subscriber_id as string)
  // Subscribers may have been deactivated since; show them so they can be removed.
  const { data: subscriberProfiles } = ids.length
    ? await admin.from('profiles').select('id, name, email, role, avatar_initials, job_title, department, manager_id, employee_status').in('id', ids)
    : { data: [] as Person[] }
  const subscribers = ids.map(id => (subscriberProfiles ?? []).find(p => p.id === id)).filter(Boolean) as Person[]
  const manager = me?.manager_id ? directory.find(p => p.id === me.manager_id) ?? null : null
  const self = { id: me!.id, name: me!.name, email: me!.email, role: me!.role, avatar_initials: me!.avatar_initials, job_title: me!.job_title,
    department: me!.department, manager_id: me!.manager_id, employee_status: me!.employee_status } as Person

  return (
    <InitiativesClient
      me={me as Profile}
      owner={self}
      mode="mine"
      access={{ isOwner: true, isSubscriber: false }}
      week={thisWeek}
      currentWeek={thisWeek}
      {...plan}
      subscribers={subscribers}
      directory={directory}
      manager={manager}
    />
  )
}
