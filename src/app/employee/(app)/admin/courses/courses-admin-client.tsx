'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Btn, EmptyState } from '@/components/ui/form'
import { ProgressBar } from '@/components/ui/progress-bar'
import { createClient } from '@/lib/supabase/client'
import { minutesLabel } from '@/lib/lms/shared'
import type { Course } from '@/types'

type Stats = Record<string, { lessons: number; questions: number; assigned: number; completed: number }>

export function CoursesAdminClient({ courses, stats }: { courses: Course[]; stats: Stats }) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)

  const createCourse = async () => {
    setBusy('new'); setMsg(null)
    const { data, error } = await createClient().from('courses')
      .insert({ title: 'Untitled training', sort_order: (courses.at(-1)?.sort_order ?? 0) + 10 }).select('id').single()
    if (error) { setMsg({ tone: 'err', text: error.message }); setBusy(null); return }
    router.push(`/employee/admin/courses/${data.id}`)
  }

  const assignAll = async (c: Course) => {
    if (!confirm(`Assign "${c.title}" to every employee who doesn't have it yet?`)) return
    setBusy(c.id); setMsg(null)
    const res = await fetch('/api/lms/admin/assignments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user_ids: 'all-employees', course_ids: [c.id] }) })
    const json = await res.json().catch(() => ({}))
    setBusy(null)
    if (!res.ok) { setMsg({ tone: 'err', text: json.error ?? 'Failed' }); return }
    setMsg({ tone: 'ok', text: `"${c.title}" assigned to ${json.created} more ${json.created === 1 ? 'person' : 'people'}.` })
    router.refresh()
  }

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <div className="flex items-end justify-between gap-3 flex-wrap mb-6">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>Training Management</div>
          <h1 className="text-xl md:text-2xl font-extrabold">Manage Trainings</h1>
          <p className="text-[13px] text-gray-400 mt-1">Create trainings with reading, YouTube videos, resources and quizzes (multiple choice & essay). Trainings marked <b>required for onboarding</b> are assigned automatically to every new employee.</p>
        </div>
        <Btn onClick={createCourse} disabled={busy === 'new'}>+ New training</Btn>
      </div>
      {msg && <div className="mb-4 text-[13px] rounded-lg px-3 py-2" role="status" style={msg.tone === 'ok' ? { background: '#f0fdf4', color: '#15803d' } : { background: '#fef2f2', color: '#b91c1c' }}>{msg.text}</div>}

      <Card className="!p-0 overflow-hidden">
        {courses.length === 0 ? <EmptyState icon="▤" message="No trainings yet" sub="Create your first onboarding training." /> : courses.map(c => {
          const s = stats[c.id]
          const rate = s.assigned ? Math.round((s.completed / s.assigned) * 100) : 0
          return (
            <div key={c.id} className="flex flex-col md:flex-row md:items-center gap-3 md:gap-5 px-5 py-4 border-b border-[#e8e6e3] last:border-0" data-testid="course-admin-row">
              <Link href={`/employee/admin/courses/${c.id}`} className="flex-1 min-w-0 no-underline text-inherit group">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[14.5px] font-bold group-hover:text-[#D42020]">{c.title}</span>
                  <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-px rounded" style={c.is_published ? { background: '#dcfce7', color: '#15803d' } : { background: '#f3f4f6', color: '#6b7280' }}>{c.is_published ? 'Published' : 'Draft'}</span>
                  {c.required_for_onboarding && <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-px rounded" style={{ background: 'rgba(212,32,32,0.08)', color: '#D42020' }}>Required</span>}
                </div>
                <div className="text-[12px] text-gray-400 mt-0.5">
                  {c.category} · {minutesLabel(c.estimated_minutes)} · {s.lessons} lesson{s.lessons === 1 ? '' : 's'}{s.questions ? ` · ${s.questions}-question quiz` : ''}{c.requires_acknowledgement ? ' · sign-off' : ''} · due within {c.due_days} days
                </div>
              </Link>
              <div className="md:w-52">
                <div className="flex justify-between text-[11.5px] text-gray-500 mb-1"><span>{s.completed}/{s.assigned} completed</span><span className="font-semibold">{rate}%</span></div>
                <ProgressBar value={rate} height={5} />
              </div>
              <div className="flex gap-2 md:w-64 md:justify-end">
                {c.is_published && <Btn size="sm" variant="secondary" disabled={busy === c.id} onClick={() => assignAll(c)}>Assign to all</Btn>}
                <Link href={`/employee/admin/courses/${c.id}`} className="px-3.5 py-1.5 text-xs font-semibold rounded-lg text-white no-underline" style={{ background: '#1a1a1a' }}>Edit</Link>
              </div>
            </div>
          )
        })}
      </Card>
    </div>
  )
}
