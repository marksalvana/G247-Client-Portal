import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Card, StatCard } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/form'
import { ProgressRing } from '@/components/lms/progress-ring'
import { StatusPill } from '@/components/lms/status-pill'
import { myAssignments, sortForWork } from '@/lib/lms/queries'
import { displayStatus, dueLabel, fmtShort, isOverdue, minutesLabel, todayISO } from '@/lib/lms/shared'
import { createAdminClient } from '@/lib/supabase/admin'
import { ensureBalances } from '@/lib/leave/server'
import { fmtRange, summarizeBalance } from '@/lib/leave/shared'
import { LeaveCreditCards } from '@/components/leave/credit-cards'
import { cookies } from 'next/headers'
import { AnnouncementsSection } from '@/components/announcements/announcements-section'
import { ANNOUNCEMENTS_EXPANDED_COOKIE, byDashboardOrder, isNewAnnouncement, startsExpanded } from '@/lib/announcements/shared'
import { isHrProfile } from '@/lib/portal'
import type { Announcement, LeaveBalance, LeaveRequest, LeaveType } from '@/types'

export const dynamic = 'force-dynamic'

// Employee Portal dashboard, top to bottom: active company announcements (if
// any), a prompt when a performance review awaits acknowledgement, leave
// credits (employee role only), then the training summary (full lists under
// Onboarding → My Trainings).
export default async function EmployeeDashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login?portal=employee')
  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  const { rows } = await myAssignments(supabase, user.id)

  const required = rows.filter(r => r.course.required_for_onboarding)
  const requiredDone = required.filter(r => r.assignment.status === 'completed').length
  const onboardingPct = required.length ? Math.round((requiredDone / required.length) * 100) : 100
  const open = sortForWork(rows.filter(r => r.assignment.status !== 'completed'))
  const completed = rows.filter(r => r.assignment.status === 'completed')
  const inProgress = open.filter(r => r.assignment.status === 'in_progress')
  const notStarted = open.filter(r => r.assignment.status === 'assigned')
  const overdue = open.filter(r => isOverdue(r.assignment))
  // Remaining time ≈ the unfinished share of each open course's estimated length.
  const minutesLeft = open.reduce((sum, r) => sum + Math.round(r.course.estimated_minutes * (100 - r.assignment.progress_percent) / 100), 0)
  const nextUp = open[0]
  const firstName = (profile?.name ?? '').split(' ')[0] || 'there'
  const announcementsExpanded = startsExpanded((await cookies()).get(ANNOUNCEMENTS_EXPANDED_COOKIE)?.value)
  const [leave, announcements, { count: reviewsToAck }] = await Promise.all([
    profile?.role === 'employee' ? leaveSummary(supabase, user.id) : null,
    activeAnnouncements(supabase),
    // Own performance reviews shared by HR and not yet acknowledged.
    supabase.from('performance_reviews').select('id', { count: 'exact', head: true })
      .eq('employee_id', user.id).eq('status', 'shared').is('acknowledged_at', null),
  ])

  const cards = [
    { label: 'Assigned',       value: rows.length,        sub: 'trainings',                                   color: '#1a1a1a', icon: '◆', tab: 'todo' },
    { label: 'Completed',      value: completed.length,   sub: rows.length ? `${Math.round(completed.length / rows.length * 100)}% of assigned` : 'none yet', color: '#22a861', icon: '✓', tab: 'completed' },
    { label: 'In progress',    value: inProgress.length,  sub: 'started',                                     color: '#2563eb', icon: '◔', tab: 'todo' },
    { label: 'Not started',    value: notStarted.length,  sub: 'to begin',                                    color: '#6b7280', icon: '○', tab: 'todo' },
    { label: 'Overdue',        value: overdue.length,     sub: overdue.length ? 'needs attention' : 'all on track', color: '#D42020', icon: '!', tab: 'todo' },
    { label: 'Time remaining', value: minutesLeft ? minutesLabel(minutesLeft) : '0 min', sub: 'estimated', color: '#7c3aed', icon: '◷', tab: 'todo' },
  ]

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <div className="mb-6 md:mb-7">
        <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>Dashboard</div>
        <h1 className="text-[20px] md:text-[26px] font-extrabold">Welcome, {firstName} 👋</h1>
        <p className="text-[13px] md:text-[14px] text-gray-400 mt-1">
          {[profile?.job_title, profile?.department].filter(Boolean).join(' · ') || 'G247 team member'}
          {profile?.start_date ? ` · Started ${fmtShort(profile.start_date)}` : ''}
        </p>
      </div>

      {announcements.length > 0 && (
        <AnnouncementsSection
          announcements={announcements}
          initialExpanded={announcementsExpanded}
          newIds={announcements.filter(a => isNewAnnouncement(a, requestTime())).map(a => a.id)}
          manageHref={isHrProfile(profile) ? '/employee/hr/announcements' : null}
        />
      )}

      {!!reviewsToAck && (
        <Link href={isHrProfile(profile) ? '/employee/hr/performance?tab=my' : '/employee/performance'} data-testid="dashboard-review-banner"
          className="mb-7 flex items-center gap-3 rounded-xl px-4 py-3 border no-underline text-inherit hover:shadow-sm transition-shadow"
          style={{ background: '#fffbeb', borderColor: '#fcd34d' }}>
          <span className="text-[20px]" aria-hidden>★</span>
          <span className="flex-1 text-[13.5px]" style={{ color: '#92400e' }}>
            <b>You have {reviewsToAck === 1 ? 'a new performance review' : `${reviewsToAck} new performance reviews`}</b> to read and acknowledge.
          </span>
          <span className="text-[12.5px] font-bold" style={{ color: '#D42020' }}>View →</span>
        </Link>
      )}

      {leave && (
        <section className="mb-7" data-testid="dashboard-leave">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h2 className="text-[13px] font-bold uppercase tracking-[1px] text-gray-500">Leave credits · {leave.year}</h2>
            <Link href="/employee/leave" className="text-[12.5px] font-semibold" style={{ color: '#D42020' }}>Go to My Leave →</Link>
          </div>
          <LeaveCreditCards summaries={leave.summaries} className="mb-2.5" testId="dashboard-leave-credits" compact />
          <div className="text-[12.5px] text-gray-500 flex gap-x-5 gap-y-1 flex-wrap" data-testid="dashboard-leave-status">
            <span>{leave.pending === 0 ? 'No leave requests awaiting approval' : `${leave.pending} leave request${leave.pending === 1 ? '' : 's'} awaiting approval`}</span>
            {leave.next && <span>Next leave: <b className="text-gray-700">{fmtRange(leave.next.start_date, leave.next.end_date, leave.next.half_day)}</b></span>}
          </div>
        </section>
      )}

      <div className="flex items-center justify-between mb-3">
        <h2 className="text-[13px] font-bold uppercase tracking-[1px] text-gray-500">Training summary</h2>
        <Link href="/employee/trainings" className="text-[12.5px] font-semibold" style={{ color: '#D42020' }}>Go to My Trainings →</Link>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[300px_1fr] gap-3 mb-5" data-testid="training-summary">
        <Card className="flex items-center gap-4 !px-4 !py-3">
          <ProgressRing value={onboardingPct} size={76} stroke={7} label="onboarding" />
          <div className="min-w-0">
            <div className="text-[14px] font-extrabold mb-0.5" data-testid="onboarding-summary">
              {required.length === 0 ? 'No required trainings' : `${requiredDone} of ${required.length} required trainings done`}
            </div>
            <div className="text-[12px] text-gray-500 leading-snug">
              {required.length === 0
                ? 'Nothing is assigned to you yet.'
                : requiredDone === required.length
                  ? 'Onboarding complete — great work! 🎉'
                  : nextUp ? <>Next up: <b>{nextUp.course.title}</b> — {dueLabel(nextUp.assignment).toLowerCase()}</> : 'Keep going!'}
            </div>
          </div>
        </Card>
        <div className="grid grid-cols-3 md:grid-cols-6 gap-2.5 md:gap-3">
          {cards.map(c => (
            <Link key={c.label} href={`/employee/trainings?tab=${c.tab}`} className="no-underline text-inherit block hover:-translate-y-px transition-transform" data-testid="summary-card">
              <StatCard label={c.label} value={c.value} sub={c.sub} color={c.color} icon={c.icon} size="sm" />
            </Link>
          ))}
        </div>
      </div>

      {overdue.length > 0 && (
        <div className="mb-5 rounded-xl px-4 py-3 text-[13px] font-semibold border" style={{ background: '#fef2f2', borderColor: '#fecaca', color: '#b91c1c' }}>
          ⚠ You have {overdue.length} overdue training{overdue.length === 1 ? '' : 's'}. Please complete {overdue.length === 1 ? 'it' : 'them'} as soon as possible.
        </div>
      )}

      <Card>
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-[15px] font-bold">Up next</h2>
          {open.length > 3 && <Link href="/employee/trainings" className="text-[12.5px] font-semibold" style={{ color: '#D42020' }}>+{open.length - 3} more in My Trainings →</Link>}
        </div>
        {open.length === 0
          ? <EmptyState icon="✓" message="You're all caught up" sub="No open trainings right now." />
          : open.slice(0, 3).map(({ assignment: a, course: c }) => (
            <Link key={a.id} href={`/employee/trainings/${c.id}`} data-testid="up-next"
              className="flex items-center gap-4 py-3 border-b border-[#e8e6e3] last:border-0 no-underline text-inherit group">
              <div className="flex-1 min-w-0">
                <div className="text-[14px] font-bold truncate group-hover:text-[#D42020] transition-colors">{c.title}</div>
                <div className="text-[12px] mt-0.5" style={{ color: isOverdue(a) ? '#b91c1c' : '#9ca3af' }}>
                  {dueLabel(a)} · {a.progress_percent}% done
                </div>
              </div>
              <StatusPill status={displayStatus(a)} />
              <span className="text-[12.5px] font-bold px-3 py-1.5 rounded-lg text-white flex-shrink-0" style={{ background: '#D42020' }}>
                {a.status === 'in_progress' ? 'Continue' : 'Start'} →
              </span>
            </Link>
          ))}
      </Card>
    </div>
  )
}

// The server's clock for this request ("New" tags are decided here so the
// server and browser render the same thing).
const requestTime = () => Date.now()

// Announcements that are live right now (the RLS policy already limits staff
// to active ones; the filter also applies it for HR, who can read them all).
async function activeAnnouncements(supabase: Awaited<ReturnType<typeof createClient>>) {
  const now = new Date().toISOString()
  const { data } = await supabase.from('announcements').select('*')
    .lte('starts_at', now).or(`ends_at.is.null,ends_at.gt."${now}"`)
  return ((data ?? []) as Announcement[]).sort(byDashboardOrder)
}

// This year's leave credits for one employee, computed exactly like My Leave
// (creating any missing, pro-rata balance rows first). RLS: own rows only.
async function leaveSummary(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const year = new Date().getFullYear()
  await ensureBalances(createAdminClient(), [userId], year)
  const [{ data: types }, { data: balances }, { data: requests }] = await Promise.all([
    supabase.from('leave_types').select('*').eq('is_active', true).order('sort_order'),
    supabase.from('leave_balances').select('*').eq('user_id', userId).eq('year', year),
    supabase.from('leave_requests').select('*').eq('user_id', userId).in('status', ['pending', 'approved']).order('start_date'),
  ])
  const mine = (requests ?? []) as LeaveRequest[]
  const summaries = ((types ?? []) as LeaveType[]).map(t =>
    summarizeBalance(t, ((balances ?? []) as LeaveBalance[]).find(b => b.leave_type_id === t.id) ?? null, mine, year))
  const today = todayISO()
  return {
    year,
    summaries,
    pending: mine.filter(r => r.status === 'pending').length,
    next: mine.find(r => r.status === 'approved' && r.end_date >= today) ?? null,
  }
}
