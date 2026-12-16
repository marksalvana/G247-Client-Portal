import { requireLmsAdminApi, assignCourses, jsonError } from '@/lib/lms/server'
import { readJsonBody, errorMessage } from '@/lib/lms/shared'

export const dynamic = 'force-dynamic'

// Assign courses to people. Body: { user_ids: string[], course_ids: string[], due_date?: 'YYYY-MM-DD' }
// user_ids = 'all-employees' assigns to every active employee (deactivated staff are skipped).
export async function POST(req: Request) {
  const gate = await requireLmsAdminApi()
  if ('error' in gate) return gate.error
  const { admin, user } = gate
  const body = await readJsonBody(req)
  let userIds: string[] = Array.isArray(body.user_ids) ? body.user_ids.map(String) : []
  if (body.user_ids === 'all-employees') {
    const { data } = await admin.from('profiles').select('id').in('role', ['superadmin', 'pm', 'employee']).eq('employee_status', 'active')   // not offboarded staff
    userIds = (data ?? []).map(p => p.id)
  }
  const courseIds: string[] = Array.isArray(body.course_ids) ? body.course_ids.map(String) : []
  if (!userIds.length || !courseIds.length) return jsonError(400, 'Pick at least one person and one course')
  const dueDate = typeof body.due_date === 'string' && body.due_date ? body.due_date : null
  if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return jsonError(400, 'Invalid due date')
  const { data: published } = await admin.from('courses').select('id').in('id', courseIds).eq('is_published', true)
  if ((published ?? []).length !== courseIds.length) return jsonError(400, 'Only published courses can be assigned')
  try {
    const created = await assignCourses(admin, { userIds, courseIds, assignedBy: user.id, dueDate })
    return Response.json({ ok: true, created })
  } catch (e) {
    return jsonError(400, errorMessage(e))
  }
}
