// ─────────────────────────────────────────────────────────────────────────────
// Server-side LMS + employee-access logic. Everything here runs with the
// service-role client, so callers MUST authenticate/authorise first.
// ─────────────────────────────────────────────────────────────────────────────
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { isEmployeeRole, isHrProfile } from '@/lib/portal'
import { addDays, todayISO } from '@/lib/lms/shared'

type Admin = SupabaseClient

// ── Auth helpers for route handlers ─────────────────────────────────────────

export async function getSessionProfile() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { user: null, profile: null, supabase }
  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  return { user, profile, supabase }
}

export const jsonError = (status: number, error: string) => Response.json({ error }, { status })

// ── Completion ──────────────────────────────────────────────────────────────

// A course is complete when every lesson is done, the quiz (if the course has
// questions) is passed, and the acknowledgement (if required) is signed.
// Completion is sticky: adding content later doesn't un-complete a record.
export async function recomputeAssignment(admin: Admin, userId: string, courseId: string) {
  const [{ data: assignment }, { data: course }, lessons, done, questions, { data: attempts }] = await Promise.all([
    admin.from('course_assignments').select('*').eq('user_id', userId).eq('course_id', courseId).maybeSingle(),
    admin.from('courses').select('requires_acknowledgement').eq('id', courseId).single(),
    admin.from('lessons').select('id', { count: 'exact', head: true }).eq('course_id', courseId),
    admin.from('lesson_progress').select('lesson_id', { count: 'exact', head: true }).eq('user_id', userId).eq('course_id', courseId),
    admin.from('quiz_questions').select('id', { count: 'exact', head: true }).eq('course_id', courseId),
    admin.from('quiz_attempts').select('score, passed').eq('user_id', userId).eq('course_id', courseId).order('score', { ascending: false }),
  ])
  if (!assignment || !course) return null

  const hasQuiz = (questions.count ?? 0) > 0
  const quizPassed = (attempts ?? []).some(a => a.passed)
  const needsAck = !!course.requires_acknowledgement
  const total = (lessons.count ?? 0) + (hasQuiz ? 1 : 0) + (needsAck ? 1 : 0)
  const completedParts = Math.min(done.count ?? 0, lessons.count ?? 0) + (hasQuiz && quizPassed ? 1 : 0) + (needsAck && assignment.acknowledged_at ? 1 : 0)
  const nowComplete = total > 0 && completedParts >= total
  const wasComplete = assignment.status === 'completed'

  const update = {
    progress_percent: wasComplete ? 100 : total > 0 ? Math.round((completedParts / total) * 100) : 0,
    status: wasComplete || nowComplete ? 'completed' : (completedParts > 0 || assignment.started_at) ? 'in_progress' : 'assigned',
    completed_at: assignment.completed_at ?? (nowComplete ? new Date().toISOString() : null),
    started_at: assignment.started_at ?? (completedParts > 0 ? new Date().toISOString() : null),
    best_score: (attempts ?? []).reduce<number | null>((best, x) => (x.score != null && (best == null || x.score > best) ? x.score : best), null),
  }
  const { data } = await admin.from('course_assignments').update(update).eq('id', assignment.id).select().single()
  return data
}

// ── Assignment ──────────────────────────────────────────────────────────────

// Due date = (later of start date and today) + course.due_days, unless given.
export async function assignCourses(admin: Admin, opts: {
  userIds: string[]
  courseIds: string[]
  assignedBy: string | null
  dueDate?: string | null
}) {
  if (!opts.userIds.length || !opts.courseIds.length) return 0
  const [{ data: courses }, { data: people }] = await Promise.all([
    admin.from('courses').select('id, due_days').in('id', opts.courseIds),
    admin.from('profiles').select('id, start_date').in('id', opts.userIds),
  ])
  const today = todayISO()
  const rows = (people ?? []).flatMap(p => (courses ?? []).map(c => {
    const base = p.start_date && p.start_date > today ? p.start_date : today
    return {
      course_id: c.id, user_id: p.id, assigned_by: opts.assignedBy,
      due_date: opts.dueDate ?? addDays(base, c.due_days),
    }
  }))
  if (!rows.length) return 0
  const { error, count } = await admin.from('course_assignments')
    .upsert(rows, { onConflict: 'course_id,user_id', ignoreDuplicates: true, count: 'exact' })
  if (error) throw new Error(error.message)
  return count ?? rows.length
}

export async function assignOnboarding(admin: Admin, userId: string, assignedBy: string | null) {
  const { data: courses } = await admin.from('courses').select('id')
    .eq('is_published', true).eq('required_for_onboarding', true)
  return assignCourses(admin, { userIds: [userId], courseIds: (courses ?? []).map(c => c.id), assignedBy })
}

// ── Employee access (invites + requests) ───────────────────────────────────

export type EmployeeAccess =
  | { state: 'granted' }
  | { state: 'pending'; requestedAt: string }
  | { state: 'declined' }
  | { state: 'client'; companyName: string | null }   // belongs to a client company
  | { state: 'inactive' }                             // offboarded employee
  | { state: 'none' }

// A "bare" account has no portal access yet: a fresh sign-up (client_user
// without a company). Only bare accounts are converted to employees.
const isBare = (p: { role: string; company_id: string | null }) => p.role === 'client_user' && !p.company_id

export async function promoteToEmployee(admin: Admin, userId: string, opts: {
  startDate?: string | null; jobTitle?: string | null; department?: string | null; decidedBy: string | null
}) {
  const { error } = await admin.from('profiles').update({
    role: 'employee',
    start_date: opts.startDate ?? todayISO(),
    ...(opts.jobTitle ? { job_title: opts.jobTitle } : {}),
    ...(opts.department ? { department: opts.department } : {}),
  }).eq('id', userId)
  if (error) throw new Error(error.message)
  await admin.from('employee_access_requests')
    .update({ status: 'approved', decided_at: new Date().toISOString(), decided_by: opts.decidedBy })
    .eq('user_id', userId).eq('status', 'pending')
  await assignOnboarding(admin, userId, opts.decidedBy)
}

export async function resolveEmployeeAccess(
  user: { id: string; email?: string | null; email_confirmed_at?: string | null },
  { autoRequest = false }: { autoRequest?: boolean } = {},
): Promise<EmployeeAccess> {
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('role, company_id, employee_status').eq('id', user.id).single()
  if (!profile) return { state: 'none' }
  if (isEmployeeRole(profile.role)) return profile.employee_status === 'inactive' ? { state: 'inactive' } : { state: 'granted' }

  if (!isBare(profile)) {
    const { data: company } = profile.company_id
      ? await admin.from('companies').select('name').eq('id', profile.company_id).single()
      : { data: null }
    return { state: 'client', companyName: company?.name ?? null }
  }

  // Invited by an admin? Only trust verified emails (Google always is).
  const email = (user.email ?? '').trim().toLowerCase()
  if (email && user.email_confirmed_at) {
    const { data: invite } = await admin.from('employee_invites').select('*')
      .eq('email', email).is('accepted_at', null).maybeSingle()   // invite emails are stored lowercased
    if (invite) {
      await promoteToEmployee(admin, user.id, {
        startDate: invite.start_date, jobTitle: invite.job_title, department: invite.department, decidedBy: invite.invited_by,
      })
      await admin.from('employee_invites')
        .update({ accepted_at: new Date().toISOString(), accepted_user_id: user.id }).eq('id', invite.id)
      return { state: 'granted' }
    }
  }

  const { data: request } = await admin.from('employee_access_requests').select('*').eq('user_id', user.id).maybeSingle()
  if (request?.status === 'pending') return { state: 'pending', requestedAt: request.created_at }
  if (request?.status === 'declined') return { state: 'declined' }

  if (autoRequest) {
    const { data: created } = await admin.from('employee_access_requests')
      .upsert({ user_id: user.id, status: 'pending', created_at: new Date().toISOString(), decided_at: null, decided_by: null }, { onConflict: 'user_id' })
      .select().single()
    return { state: 'pending', requestedAt: created?.created_at ?? new Date().toISOString() }
  }
  return { state: 'none' }
}

// LMS administration (authoring, assigning, reviewing): HR users + super admins.
export async function requireLmsAdminApi() {
  const { user, profile } = await getSessionProfile()
  if (!user) return { error: jsonError(401, 'Unauthorized') }
  if (!isHrProfile(profile)) return { error: jsonError(403, 'Forbidden') }
  return { user, profile, admin: createAdminClient() }
}
