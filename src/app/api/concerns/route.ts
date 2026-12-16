import { requireEmployeeApi } from '@/lib/leave/server'
import { jsonError } from '@/lib/lms/server'
import { addDays, readJsonBody, todayISO } from '@/lib/lms/shared'
import { isISODate } from '@/lib/leave/shared'
import { CONCERN_CATEGORY_IDS, CONCERN_LIMITS as L } from '@/lib/concerns/shared'
import { isUuid, text } from '@/lib/concerns/server'
import type { ConcernCategory } from '@/types'

export const dynamic = 'force-dynamic'

const MAX_REPORTS_PER_DAY = 10

// An employee reports a concern to HR.
// Body: { category, description, subject_user_id?, subject_name?, incident_date?, witnesses?, urgent? }
export async function POST(req: Request) {
  const ctx = await requireEmployeeApi()
  if ('error' in ctx) return ctx.error
  const { admin, user, profile } = ctx
  const body = await readJsonBody(req)

  const category = body.category as ConcernCategory
  if (!CONCERN_CATEGORY_IDS.includes(category)) return jsonError(400, 'Choose what the concern is about.')

  const description = text(body.description)
  if (description.length < L.descriptionMin) return jsonError(400, `Describe what happened in at least ${L.descriptionMin} characters.`)
  if (description.length > L.descriptionMax) return jsonError(400, `The description is too long (max ${L.descriptionMax} characters).`)

  const witnesses = text(body.witnesses)
  if (witnesses.length > L.textMax) return jsonError(400, `Witnesses is too long (max ${L.textMax} characters).`)

  let incidentDate: string | null = null
  if (body.incident_date != null && body.incident_date !== '') {
    if (!isISODate(body.incident_date)) return jsonError(400, 'Enter a valid date for when it happened.')
    // todayISO() is the UTC date; Australian users are up to a day ahead of it.
    if (body.incident_date > addDays(todayISO(), 1)) return jsonError(400, 'The date it happened can’t be in the future.')
    if (body.incident_date < '2000-01-01') return jsonError(400, 'Enter a valid date for when it happened.')
    incidentDate = body.incident_date
  }

  // Who it's about: a colleague from the staff list, or free text (e.g. a
  // client or contractor), or nobody in particular.
  let subjectId: string | null = null
  let subjectName: string | null = text(body.subject_name) || null
  if (body.subject_user_id != null && body.subject_user_id !== '') {
    if (!isUuid(body.subject_user_id)) return jsonError(400, 'Choose a colleague from the list.')
    if (body.subject_user_id === user.id) return jsonError(400, 'You can’t name yourself as the person the concern is about.')
    const { data: subject } = await admin.from('profiles').select('id, name')
      .eq('id', body.subject_user_id).in('role', ['superadmin', 'pm', 'employee']).maybeSingle()
    if (!subject) return jsonError(400, 'Choose a colleague from the list.')
    subjectId = subject.id
    subjectName = subject.name
  }
  if (subjectName && subjectName.length > L.nameMax) return jsonError(400, `The name is too long (max ${L.nameMax} characters).`)

  // Light abuse guard: the form is free to use, but not to flood HR.
  const since = new Date(Date.now() - 86_400_000).toISOString()
  const { count } = await admin.from('employee_concerns').select('id', { count: 'exact', head: true })
    .eq('reporter_id', user.id).gte('created_at', since)
  if ((count ?? 0) >= MAX_REPORTS_PER_DAY) return jsonError(429, 'You’ve sent a lot of reports today. Please contact HR directly if this is urgent.')

  const { data: concern, error } = await admin.from('employee_concerns').insert({
    reporter_id: user.id,
    reporter_name: profile.name,
    category,
    subject_user_id: subjectId,
    subject_name: subjectName,
    incident_date: incidentDate,
    description,
    witnesses: witnesses || null,
    urgent: body.urgent === true,
  }).select().single()
  if (error || !concern) return jsonError(400, error?.message ?? 'Could not submit the report.')

  await admin.from('employee_concern_updates').insert({
    concern_id: concern.id, author_id: user.id, author_role: 'reporter', kind: 'status', status: 'new',
  })
  return Response.json({ concern })
}
