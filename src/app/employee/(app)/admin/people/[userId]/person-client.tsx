'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Btn, Field, Input, Select } from '@/components/ui/form'
import { Avatar } from '@/components/ui/avatar'
import { ProgressBar } from '@/components/ui/progress-bar'
import { StatusPill } from '@/components/lms/status-pill'
import { ProgressRing } from '@/components/lms/progress-ring'
import { createClient } from '@/lib/supabase/client'
import { ROLE_LABELS } from '@/lib/portal'
import { displayStatus, errorMessage, fmtShort } from '@/lib/lms/shared'
import type { Course, CourseAssignment, Profile } from '@/types'

type Attempt = { course_id: string; score: number; passed: boolean; created_at: string }

export function PersonClient({ person, courses, assignments, attempts }: {
  person: Profile; courses: Course[]; assignments: CourseAssignment[]; attempts: Attempt[]
}) {
  const router = useRouter()
  const [assign, setAssign] = useState({ course_id: '', due_date: '' })
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)

  const courseById = new Map(courses.map(c => [c.id, c]))
  const rows = assignments.filter(a => courseById.has(a.course_id))
    .sort((a, b) => courseById.get(a.course_id)!.sort_order - courseById.get(b.course_id)!.sort_order)
  const required = rows.filter(a => courseById.get(a.course_id)!.required_for_onboarding)
  const pct = required.length ? Math.round(required.filter(a => a.status === 'completed').length / required.length * 100) : 0
  const assignable = courses.filter(c => c.is_published && !assignments.some(a => a.course_id === c.id))
  const missingRequired = assignable.filter(c => c.required_for_onboarding)
  const isEmployee = ['superadmin', 'pm', 'employee'].includes(person.role)

  const run = async (key: string, fn: () => Promise<void>, ok?: string) => {
    setBusy(key); setMsg(null)
    try { await fn(); if (ok) setMsg({ tone: 'ok', text: ok }); router.refresh() }
    catch (e) { setMsg({ tone: 'err', text: errorMessage(e) }) }
    finally { setBusy(null) }
  }
  const api = async (url: string, body?: unknown) => {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'Action failed')
  }
  const db = createClient()

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <Link href="/employee/admin/people" className="text-[12.5px] font-semibold text-gray-400 hover:text-gray-600">← Training Progress</Link>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4 mt-3 mb-5">
        <Card>
          <div className="flex items-center gap-3.5 mb-5">
            <Avatar initials={person.avatar_initials} size="lg" color="#1a1a1a" />
            <div>
              <h1 className="text-xl font-extrabold">{person.name}</h1>
              <div className="text-[13px] text-gray-400">{person.email} · {ROLE_LABELS[person.role]}</div>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[13px]">
            {[['Job title', person.job_title], ['Department', person.department], ['Start date', fmtShort(person.start_date)]].map(([l, v]) => (
              <div key={l as string}><div className="text-[11px] font-bold uppercase tracking-wide text-gray-400">{l}</div><div className="font-semibold mt-0.5">{v || '—'}</div></div>
            ))}
          </div>
          <Link href={`/employee/hr/employees/${person.id}`} className="inline-block text-[12.5px] font-semibold mt-4" style={{ color: '#D42020' }}>
            Edit employee record, role & access →
          </Link>
        </Card>
        <Card className="flex items-center gap-5">
          <ProgressRing value={pct} size={104} label="onboarding" />
          <div className="text-[13px] text-gray-500">
            <div className="text-[15px] font-extrabold text-gray-900 mb-1">{required.filter(a => a.status === 'completed').length}/{required.length} required</div>
            {rows.length} training{rows.length === 1 ? '' : 's'} assigned
          </div>
        </Card>
      </div>

      {msg && <div className="mb-4 text-[13px] rounded-lg px-3 py-2" role="status" style={msg.tone === 'ok' ? { background: '#f0fdf4', color: '#15803d' } : { background: '#fef2f2', color: '#b91c1c' }}>{msg.text}</div>}

      <Card className="!p-0 overflow-hidden mb-5">
        <div className="flex items-center justify-between gap-3 flex-wrap px-5 py-4 border-b border-[#e8e6e3]">
          <h2 className="text-[15px] font-bold">Assigned trainings</h2>
          {missingRequired.length > 0 && isEmployee && (
            <Btn size="sm" disabled={busy === 'onboarding'} onClick={() => run('onboarding',
              () => api('/api/lms/admin/assignments', { user_ids: [person.id], course_ids: missingRequired.map(c => c.id) }),
              `Assigned ${missingRequired.length} onboarding training${missingRequired.length === 1 ? '' : 's'}`)}>
              Assign missing onboarding ({missingRequired.length})
            </Btn>
          )}
        </div>
        {rows.length === 0 ? <div className="px-5 py-8 text-center text-[13px] text-gray-400">No trainings assigned.</div> : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead><tr className="text-left text-[11px] uppercase tracking-wide text-gray-400 border-b border-[#e8e6e3]">
                <th className="px-5 py-2.5 font-bold">Course</th><th className="px-3 py-2.5 font-bold">Status</th><th className="px-3 py-2.5 font-bold w-40">Progress</th>
                <th className="px-3 py-2.5 font-bold">Due date</th><th className="px-3 py-2.5 font-bold">Completed</th><th className="px-3 py-2.5 font-bold">Quiz</th><th className="px-5 py-2.5" />
              </tr></thead>
              <tbody>
                {rows.map(a => {
                  const c = courseById.get(a.course_id)!
                  const tries = attempts.filter(t => t.course_id === a.course_id)
                  return (
                    <tr key={a.id} className="border-b border-[#f0eeed] last:border-0" data-testid="person-assignment">
                      <td className="px-5 py-3"><div className="font-semibold">{c.title}</div><div className="text-[11px] text-gray-400">{c.required_for_onboarding ? 'Required' : 'Optional'}{!c.is_published ? ' · unpublished' : ''}</div></td>
                      <td className="px-3 py-3"><StatusPill status={displayStatus(a)} /></td>
                      <td className="px-3 py-3"><div className="text-[11.5px] text-gray-500 mb-1">{a.progress_percent}%</div><ProgressBar value={a.progress_percent} height={5} /></td>
                      <td className="px-3 py-3">
                        <input type="date" defaultValue={a.due_date ?? ''} disabled={busy === a.id || a.status === 'completed'} aria-label={`Due date for ${c.title}`}
                          className="px-2 py-1 border border-[#e8e6e3] rounded-md text-[12.5px] disabled:bg-transparent disabled:border-transparent"
                          onChange={e => run(a.id, async () => {
                            const { error } = await db.from('course_assignments').update({ due_date: e.target.value || null }).eq('id', a.id)
                            if (error) throw new Error(error.message)
                          }, 'Due date updated')} />
                      </td>
                      <td className="px-3 py-3 text-gray-600">{fmtShort(a.completed_at)}</td>
                      <td className="px-3 py-3 text-gray-600">{a.best_score != null ? `${a.best_score}%` : '—'}{tries.length ? <span className="text-[11px] text-gray-400"> · {tries.length} attempt{tries.length === 1 ? '' : 's'}</span> : null}</td>
                      <td className="px-5 py-3 whitespace-nowrap text-right">
                        <button className="text-[12px] font-semibold text-gray-500 hover:text-gray-800 mr-3 cursor-pointer" disabled={busy === a.id}
                          onClick={() => confirm(`Reset ${person.name}'s progress on "${c.title}"?`) && run(a.id, () => api(`/api/lms/admin/assignments/${a.id}/reset`), 'Progress reset')}>Reset</button>
                        <button className="text-[12px] font-semibold cursor-pointer" style={{ color: '#D42020' }} disabled={busy === a.id}
                          onClick={() => confirm(`Remove "${c.title}" from ${person.name}?`) && run(a.id, async () => {
                            const { error } = await db.from('course_assignments').delete().eq('id', a.id)
                            if (error) throw new Error(error.message)
                          }, 'Training removed')}>Remove</button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {isEmployee && assignable.length > 0 && (
        <Card>
          <h2 className="text-[15px] font-bold mb-3">Assign a training</h2>
          <div className="grid grid-cols-1 md:grid-cols-[1fr_200px_auto] gap-3 items-end">
            <Field label="Course">
              <Select value={assign.course_id} onChange={e => setAssign({ ...assign, course_id: e.target.value })}>
                <option value="">Select a course…</option>
                {assignable.map(c => <option key={c.id} value={c.id}>{c.title}{c.required_for_onboarding ? ' (required)' : ''}</option>)}
              </Select>
            </Field>
            <Field label="Due date (optional)"><Input type="date" value={assign.due_date} onChange={e => setAssign({ ...assign, due_date: e.target.value })} /></Field>
            <Btn disabled={!assign.course_id || busy === 'assign'} onClick={() => run('assign', async () => {
              await api('/api/lms/admin/assignments', { user_ids: [person.id], course_ids: [assign.course_id], due_date: assign.due_date || null })
              setAssign({ course_id: '', due_date: '' })
            }, 'Training assigned')}>Assign</Btn>
          </div>
          <p className="text-[12px] text-gray-400 mt-2">Without a due date, it defaults to the course&apos;s &quot;due within&quot; days from today (or the start date).</p>
        </Card>
      )}
    </div>
  )
}
