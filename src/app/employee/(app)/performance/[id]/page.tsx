import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { isHrProfile } from '@/lib/portal'
import { ReviewSheet, StagePill, fmtPeriod } from '@/components/performance/review-ui'
import { reviewTypeLabel } from '@/lib/performance/shared'
import { AcknowledgeCard } from './acknowledge-card'
import type { PerformanceReview } from '@/types'

export const dynamic = 'force-dynamic'

// An employee's own shared review. Drafts and other people's reviews 404.
export default async function MyReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login?portal=employee')
  const [{ data: profile }, { data }] = await Promise.all([
    supabase.from('profiles').select('role, is_hr, employee_status').eq('id', user.id).single(),
    supabase.from('performance_reviews').select('*').eq('id', id).eq('employee_id', user.id).eq('status', 'shared').maybeSingle(),
  ])
  if (!data) notFound()
  const review = data as PerformanceReview
  const back = isHrProfile(profile) ? '/employee/hr/performance?tab=my' : '/employee/performance'

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <Link href={back} className="text-[12.5px] font-semibold no-underline" style={{ color: '#D42020' }}>← My reviews</Link>
      <div className="mt-2 mb-5">
        <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>{fmtPeriod(review)}</div>
        <h1 className="text-xl md:text-2xl font-extrabold flex items-center gap-2 flex-wrap">{reviewTypeLabel(review.review_type)} <StagePill review={review} /></h1>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-4">
        <div className="min-w-0"><ReviewSheet review={review} /></div>
        <div>{!review.acknowledged_at && <AcknowledgeCard reviewId={review.id} />}</div>
      </div>
    </div>
  )
}
