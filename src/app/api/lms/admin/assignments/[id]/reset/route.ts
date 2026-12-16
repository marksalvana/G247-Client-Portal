import { requireLmsAdminApi, jsonError } from '@/lib/lms/server'

export const dynamic = 'force-dynamic'

// Reset someone's progress on a course (e.g. annual refresher).
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireLmsAdminApi()
  if ('error' in gate) return gate.error
  const { admin } = gate
  const { id } = await params
  const { data: a } = await admin.from('course_assignments').select('*').eq('id', id).maybeSingle()
  if (!a) return jsonError(404, 'Assignment not found')
  await Promise.all([
    admin.from('lesson_progress').delete().eq('user_id', a.user_id).eq('course_id', a.course_id),
    admin.from('quiz_attempts').delete().eq('user_id', a.user_id).eq('course_id', a.course_id),
  ])
  const { data } = await admin.from('course_assignments').update({
    status: 'assigned', progress_percent: 0, started_at: null, completed_at: null, acknowledged_at: null, best_score: null,
  }).eq('id', id).select().single()
  return Response.json({ assignment: data })
}
