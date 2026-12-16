import { createAdminClient } from '@/lib/supabase/admin'
import { employeeCourseContext } from '@/lib/lms/employee-guard'
import { jsonError, recomputeAssignment } from '@/lib/lms/server'

export const dynamic = 'force-dynamic'

export async function POST(_req: Request, { params }: { params: Promise<{ lessonId: string }> }) {
  const { lessonId } = await params
  const { data: lesson } = await createAdminClient().from('lessons').select('id, course_id').eq('id', lessonId).maybeSingle()
  if (!lesson) return jsonError(404, 'Lesson not found')

  const ctx = await employeeCourseContext(lesson.course_id)
  if ('error' in ctx) return ctx.error
  const { admin, user } = ctx

  const { error } = await admin.from('lesson_progress')
    .upsert({ user_id: user.id, lesson_id: lesson.id, course_id: lesson.course_id }, { onConflict: 'user_id,lesson_id', ignoreDuplicates: true })
  if (error) return jsonError(400, error.message)
  const assignment = await recomputeAssignment(admin, user.id, lesson.course_id)
  return Response.json({ assignment })
}
