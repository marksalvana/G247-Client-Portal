import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { isHrProfile } from '@/lib/portal'
import { ConcernDetailClient } from './concern-detail-client'
import type { ConcernUpdate, EmployeeConcern } from '@/types'

export const dynamic = 'force-dynamic'

export default async function ConcernPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ submitted?: string }>
}) {
  const { id } = await params
  const { submitted } = await searchParams
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login?portal=employee')
  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()

  // RLS decides who can see the report and which timeline entries (internal
  // HR notes are only returned to HR handling the case).
  const { data: concern } = await supabase.from('employee_concerns').select('*').eq('id', id).maybeSingle()
  if (!concern) notFound()
  const { data: updates } = await supabase.from('employee_concern_updates').select('*').eq('concern_id', id).order('created_at')

  const viewer = concern.reporter_id === user.id ? 'reporter' : 'handler'
  // Handlers (HR) see staff names; the reporter sees "HR team" instead.
  let staffNames: Record<string, string> = {}
  let subjectStatus: string | null = null
  if (viewer === 'handler' && isHrProfile(profile)) {
    const { data: staff } = await supabase.from('profiles').select('id, name, employee_status').in('role', ['superadmin', 'pm', 'employee'])
    staffNames = Object.fromEntries((staff ?? []).map(s => [s.id, s.name]))
    subjectStatus = (staff ?? []).find(s => s.id === concern.subject_user_id)?.employee_status ?? null
  }

  return (
    <ConcernDetailClient
      meId={user.id}
      viewer={viewer}
      concern={concern as EmployeeConcern}
      updates={(updates ?? []) as ConcernUpdate[]}
      staffNames={staffNames}
      subjectStatus={subjectStatus}
      submitted={submitted === '1'}
    />
  )
}
