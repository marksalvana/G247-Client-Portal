import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { ensureBalances } from '@/lib/leave/server'
import { assignableRoles } from '@/lib/hr/server'
import { EmployeesClient } from './employees-client'
import type { LeaveBalance, LeaveRequest, Profile } from '@/types'

export const dynamic = 'force-dynamic'

export default async function EmployeeRecordsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: me } = await supabase.from('profiles').select('*').eq('id', user!.id).single()
  const year = new Date().getFullYear()
  const admin = createAdminClient()

  const { data: staff } = await supabase.from('profiles').select('*').in('role', ['superadmin', 'pm', 'employee']).order('name')
  const people = (staff ?? []) as Profile[]
  await ensureBalances(admin, people.filter(p => p.employee_status !== 'inactive').map(p => p.id), year)

  const [{ data: types }, { data: balances }, { data: requests }, { data: assignments }, { data: courses }, { data: accessRequests }] = await Promise.all([
    supabase.from('leave_types').select('*').eq('is_active', true).order('sort_order'),
    supabase.from('leave_balances').select('*').eq('year', year),
    supabase.from('leave_requests').select('*').in('status', ['pending', 'approved']).gte('start_date', `${year}-01-01`),
    // Onboarding progress summary (HR can't read course_assignments directly).
    admin.from('course_assignments').select('user_id, course_id, status'),
    admin.from('courses').select('id').eq('required_for_onboarding', true).eq('is_published', true),
    admin.from('employee_access_requests').select('id, user_id, created_at').eq('status', 'pending').order('created_at'),
  ])
  const requiredIds = new Set((courses ?? []).map(c => c.id))
  const onboarding = Object.fromEntries(people.map(p => {
    const mine = (assignments ?? []).filter(a => a.user_id === p.id && requiredIds.has(a.course_id))
    return [p.id, { done: mine.filter(a => a.status === 'completed').length, total: mine.length }]
  }))
  const requesterIds = (accessRequests ?? []).map(r => r.user_id)
  const { data: requesters } = requesterIds.length
    ? await admin.from('profiles').select('id, name, email, avatar_initials, role, company_id').in('id', requesterIds)
    : { data: [] as Pick<Profile, 'id' | 'name' | 'email' | 'avatar_initials' | 'role' | 'company_id'>[] }

  return (
    <EmployeesClient
      me={me!}
      roles={assignableRoles(me!)}
      year={year}
      people={people}
      types={types ?? []}
      balances={(balances ?? []) as LeaveBalance[]}
      requests={(requests ?? []) as LeaveRequest[]}
      onboarding={onboarding}
      accessRequests={(accessRequests ?? []).map(r => ({ ...r, profile: (requesters ?? []).find(p => p.id === r.user_id) ?? null }))}
    />
  )
}
