import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { isEmployeeRole } from '@/lib/portal'
import { resolveEmployeeAccess } from '@/lib/lms/server'
import { EmployeeShell } from './employee-shell'
import { isHrProfile } from '@/lib/leave/server'

export default async function EmployeeLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login?portal=employee')

  let { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (!profile) redirect('/login?portal=employee')

  if (profile.employee_status === 'inactive') redirect('/employee/pending')   // offboarded
  if (!isEmployeeRole(profile.role)) {
    // Accept a pending invite (e.g. first visit after an email sign-in).
    const access = await resolveEmployeeAccess(user)
    if (access.state !== 'granted') redirect('/employee/pending')
    ;({ data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single())
  }

  // HR: items waiting for a decision (nav badges).
  let pendingLeave = 0, pendingReviews = 0, newConcerns = 0
  if (isHrProfile(profile)) {
    const [leave, reviews, concerns] = await Promise.all([
      supabase.from('leave_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase.from('quiz_attempts').select('id', { count: 'exact', head: true }).eq('status', 'pending_review'),
      // RLS hides reports about this HR user; their own reports are handled by someone else.
      supabase.from('employee_concerns').select('id', { count: 'exact', head: true }).eq('status', 'new')
        .or(`reporter_id.is.null,reporter_id.neq.${user.id}`),
    ])
    pendingLeave = leave.count ?? 0
    pendingReviews = reviews.count ?? 0
    newConcerns = concerns.count ?? 0
  }

  // Everyone: their own performance reviews shared and waiting for acknowledgement.
  const { count: reviewsToAck } = await supabase.from('performance_reviews').select('id', { count: 'exact', head: true })
    .eq('employee_id', user.id).eq('status', 'shared').is('acknowledged_at', null)

  return (
    <EmployeeShell profile={profile} pendingLeave={pendingLeave} pendingReviews={pendingReviews} newConcerns={newConcerns} reviewsToAck={reviewsToAck ?? 0}>
      {children}
    </EmployeeShell>
  )
}
