import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { ensureBalances } from '@/lib/leave/server'
import { assignableRoles } from '@/lib/hr/server'
import { EmployeeRecordClient } from './employee-record-client'
import type { LeaveBalance, LeaveRequest, PerformanceReview, Profile } from '@/types'

export const dynamic = 'force-dynamic'

export default async function EmployeeRecordPage({ params, searchParams }: {
  params: Promise<{ userId: string }>; searchParams: Promise<{ created?: string }>
}) {
  const { userId } = await params
  const { created } = await searchParams
  if (!/^[0-9a-f-]{36}$/i.test(userId)) notFound()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: me } = await supabase.from('profiles').select('*').eq('id', user!.id).single()
  // RLS: HR can read staff profiles only.
  const { data: person } = await supabase.from('profiles').select('*').eq('id', userId).in('role', ['superadmin', 'pm', 'employee']).maybeSingle()
  if (!person) notFound()

  const admin = createAdminClient()
  const year = new Date().getFullYear()
  if (person.employee_status !== 'inactive') await ensureBalances(admin, [userId], year)

  const [{ data: authUser }, { data: types }, { data: balances }, { data: requests }, { data: staff }, { data: assignments }, { data: courses }, { data: reviews }, { data: holidays }] = await Promise.all([
    admin.auth.admin.getUserById(userId),
    supabase.from('leave_types').select('*').eq('is_active', true).order('sort_order'),
    supabase.from('leave_balances').select('*').eq('user_id', userId).eq('year', year),
    supabase.from('leave_requests').select('*').eq('user_id', userId).order('start_date', { ascending: false }),
    supabase.from('profiles').select('*').in('role', ['superadmin', 'pm', 'employee']).eq('employee_status', 'active').order('name'),
    admin.from('course_assignments').select('course_id, status').eq('user_id', userId),
    admin.from('courses').select('id').eq('required_for_onboarding', true).eq('is_published', true),
    // RLS: HR sees other people's reviews (drafts included), never their own.
    supabase.from('performance_reviews').select('*').eq('employee_id', userId).order('review_date', { ascending: false }),
    // Holiday countries (for the country picker) and this year's count per country.
    supabase.from('public_holidays').select('country_code, date').gte('date', `${year}-01-01`).lte('date', `${year + 1}-12-31`),
  ])
  const holidayCounts: Record<string, number> = {}
  for (const h of holidays ?? []) if (h.date.startsWith(String(year))) holidayCounts[h.country_code] = (holidayCounts[h.country_code] ?? 0) + 1
  const countriesInUse = [...new Set([...(staff ?? []).map(s => s.country_code), ...(holidays ?? []).map(h => h.country_code)].filter(Boolean) as string[])]
  const requiredIds = new Set((courses ?? []).map(c => c.id))
  const required = (assignments ?? []).filter(a => requiredIds.has(a.course_id))
  const u = authUser?.user
  const providers = (u?.app_metadata?.providers as string[] | undefined) ?? []
  const canManage = !(person.role === 'superadmin' && me!.role !== 'superadmin')

  return (
    <EmployeeRecordClient
      me={me!}
      person={person as Profile}
      canManage={canManage}
      roles={assignableRoles(me!)}
      created={created === '1'}
      account={{
        providers: [...new Set([...(u?.identities ?? []).map(i => i.provider), ...providers])],
        lastSignIn: u?.last_sign_in_at ?? null,
        createdAt: u?.created_at ?? person.created_at,
        bannedUntil: (u as { banned_until?: string | null } | undefined)?.banned_until ?? null,
      }}
      year={year}
      types={types ?? []}
      balances={(balances ?? []) as LeaveBalance[]}
      requests={(requests ?? []) as LeaveRequest[]}
      managers={(staff ?? []).filter(s => s.id !== userId) as Profile[]}
      onboarding={{ done: required.filter(a => a.status === 'completed').length, total: required.length }}
      reviews={(reviews ?? []) as PerformanceReview[]}
      countriesInUse={countriesInUse}
      holidayCounts={holidayCounts}
    />
  )
}
