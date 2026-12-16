import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { isHrProfile } from '@/lib/portal'
import { MyReviews } from '@/components/performance/my-reviews'
import type { PerformanceReview } from '@/types'

export const dynamic = 'force-dynamic'

// Performance → My Reviews. RLS returns only the employee's own reviews that
// HR has shared (never drafts). HR users see theirs on the HR page's "My
// reviews" tab.
export default async function MyReviewsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login?portal=employee')
  const { data: profile } = await supabase.from('profiles').select('role, is_hr, employee_status').eq('id', user.id).single()
  if (isHrProfile(profile)) redirect('/employee/hr/performance?tab=my')
  const { data } = await supabase.from('performance_reviews').select('*').eq('employee_id', user.id).order('review_date', { ascending: false })

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <div className="mb-5">
        <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>Performance</div>
        <h1 className="text-xl md:text-2xl font-extrabold">My Reviews</h1>
        <p className="text-[13px] text-gray-400 mt-1">Your performance evaluations, once HR shares them with you.</p>
      </div>
      <MyReviews reviews={(data ?? []) as PerformanceReview[]} />
    </div>
  )
}
