import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { ReviewEditor } from './review-editor'
import type { PerformanceReview, Profile } from '@/types'

export const dynamic = 'force-dynamic'

export default async function ReviewPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  const { id } = await params
  const { created } = await searchParams
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login?portal=employee')

  // RLS: HR reads every review except their own (their own shared reviews
  // are on /employee/performance, like any employee's).
  const { data: review } = await supabase.from('performance_reviews').select('*').eq('id', id).maybeSingle()
  if (!review || review.employee_id === user.id) notFound()
  const [{ data: me }, { data: staff }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).single(),
    supabase.from('profiles').select('*').in('role', ['superadmin', 'pm', 'employee']).order('name'),
  ])
  const employee = (staff ?? []).find(p => p.id === review.employee_id) as Profile | undefined
  if (!employee) notFound()

  return (
    <ReviewEditor
      review={review as PerformanceReview}
      employee={employee}
      canManage={!(employee.role === 'superadmin' && me?.role !== 'superadmin')}
      reviewers={((staff ?? []) as Profile[]).filter(p => p.id !== employee.id && (p.employee_status !== 'inactive' || p.id === review.reviewer_id))}
      created={created === '1'}
    />
  )
}
