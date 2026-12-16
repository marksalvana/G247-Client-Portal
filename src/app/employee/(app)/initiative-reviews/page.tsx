import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/form'
import { rollOver, subscribedOwners } from '@/lib/initiatives/server'
import { loadPlan } from '@/lib/initiatives/plan'
import { currentWeek, MY_INITIATIVES_PATH } from '@/lib/initiatives/shared'
import { InitiativesClient } from '../initiatives/initiatives-client'
import type { Profile } from '@/types'

export const dynamic = 'force-dynamic'

// Planning → Review Initiatives: "View as" one of the colleagues who
// subscribed you — their week read-only (this week, next week's targets,
// completed in the last month), plus your feedback.
//   ?as=<owner id>   the colleague (default: the first, by name)
export default async function ReviewInitiativesPage({ searchParams }: { searchParams: Promise<{ as?: string }> }) {
  const sp = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login?portal=employee')
  const admin = createAdminClient()
  const colleagues = await subscribedOwners(admin, user.id)
  if (sp.as === user.id) redirect(MY_INITIATIVES_PATH)
  const owner = sp.as ? colleagues.find(c => c.id === sp.as) : colleagues[0]
  if (sp.as && !owner) notFound()   // not subscribed to them (don't reveal anything)

  if (!owner) {
    return (
      <div className="p-4 md:p-9 overflow-y-auto h-full">
        <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>Planning</div>
        <h1 className="text-xl md:text-2xl font-extrabold mb-5">Review Initiatives</h1>
        <Card>
          <EmptyState icon="◎" message="No one has subscribed you yet"
            sub="When colleagues add you as a subscriber on their My Initiatives page, you can view their initiatives here." />
          <p className="text-center text-[12.5px] text-gray-400 -mt-6 mb-4">Want your own plan reviewed? Add subscribers on <Link href={MY_INITIATIVES_PATH} className="font-semibold underline">My Initiatives</Link>.</p>
        </Card>
      </div>
    )
  }

  const { data: me } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  const thisWeek = currentWeek()
  await rollOver(admin, [owner.id])
  const plan = await loadPlan(supabase, owner.id, thisWeek)   // RLS: subscribers only
  return (
    <InitiativesClient
      me={me as Profile}
      owner={owner}
      mode="review"
      access={{ isOwner: false, isSubscriber: true }}
      week={thisWeek}
      currentWeek={thisWeek}
      {...plan}
      colleagues={colleagues}
    />
  )
}
