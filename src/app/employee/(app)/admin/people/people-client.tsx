'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Card, StatCard } from '@/components/ui/card'
import { Btn, Field, Input, EmptyState } from '@/components/ui/form'
import { Modal } from '@/components/ui/modal'
import { Avatar } from '@/components/ui/avatar'
import { ProgressBar } from '@/components/ui/progress-bar'
import { StatusPill } from '@/components/lms/status-pill'
import { createClient } from '@/lib/supabase/client'
import { ROLE_LABELS } from '@/lib/portal'
import { displayStatus, errorMessage, fmtShort, isOverdue, STATUS_STYLES } from '@/lib/lms/shared'
import type { Course, CourseAssignment, EmployeeInvite, Profile } from '@/types'

type RequestRow = { id: string; user_id: string; created_at: string; message: string | null; profile: Pick<Profile, 'id' | 'name' | 'email' | 'avatar_initials' | 'role' | 'company_id'> | null }
type Filter = 'all' | 'overdue' | 'incomplete' | 'complete'

export function summarize(person: Profile, courses: Course[], assignments: CourseAssignment[]) {
  const mine = assignments.filter(a => a.user_id === person.id)
  const requiredIds = new Set(courses.filter(c => c.required_for_onboarding).map(c => c.id))
  const required = mine.filter(a => requiredIds.has(a.course_id))
  const requiredDone = required.filter(a => a.status === 'completed').length
  const overdue = mine.filter(isOverdue).length
  const status = required.length === 0 ? 'No onboarding' : requiredDone === required.length ? 'Complete' : overdue ? 'Overdue' : required.some(a => a.status !== 'assigned') ? 'In progress' : 'Not started'
  return { mine, required: required.length, requiredDone, overdue, status, pct: required.length ? Math.round((requiredDone / required.length) * 100) : 0 }
}

const SUMMARY_STYLE: Record<string, { bg: string; fg: string }> = {
  'Complete': STATUS_STYLES['Completed'], 'Overdue': STATUS_STYLES['Overdue'], 'In progress': STATUS_STYLES['In progress'],
  'Not started': STATUS_STYLES['Not started'], 'No onboarding': { bg: '#f3f4f6', fg: '#9ca3af' },
}

function csvEscape(v: unknown) {
  const s = v == null ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function PeopleClient({ people, courses, assignments, requests, invites }: {
  people: Profile[]; courses: Course[]; assignments: CourseAssignment[]; requests: RequestRow[]; invites: EmployeeInvite[]
}) {
  const router = useRouter()
  const [view, setView] = useState<'list' | 'matrix'>('list')
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showInvite, setShowInvite] = useState(false)

  const rows = useMemo(() => people.map(p => ({ person: p, ...summarize(p, courses, assignments) })), [people, courses, assignments])
  const filtered = rows.filter(r => {
    const q = search.trim().toLowerCase()
    if (q && !`${r.person.name} ${r.person.email} ${r.person.job_title ?? ''} ${r.person.department ?? ''}`.toLowerCase().includes(q)) return false
    if (filter === 'overdue') return r.overdue > 0
    if (filter === 'incomplete') return r.required > 0 && r.requiredDone < r.required
    if (filter === 'complete') return r.required > 0 && r.requiredDone === r.required
    return true
  })

  const onboarding = rows.filter(r => r.required > 0)
  const fullyDone = onboarding.filter(r => r.requiredDone === r.required).length
  const totalOverdue = assignments.filter(a => isOverdue(a) && people.some(p => p.id === a.user_id)).length
  const completionRate = assignments.length ? Math.round((assignments.filter(a => a.status === 'completed').length / assignments.length) * 100) : 0

  const act = async (id: string, fn: () => Promise<Response | void>) => {
    setBusyId(id); setError(null)
    try {
      const res = await fn()
      if (res && !res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'Action failed')
      router.refresh()
    } catch (e) { setError(errorMessage(e)) } finally { setBusyId(null) }
  }

  const decide = (id: string, action: 'approve' | 'decline') => act(id, () => fetch(`/api/lms/admin/access-requests/${id}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }),
  }))
  const revokeInvite = (id: string) => act(id, async () => {
    const { error } = await createClient().from('employee_invites').delete().eq('id', id)
    if (error) throw new Error(error.message)
  })

  const exportCsv = () => {
    const courseById = new Map(courses.map(c => [c.id, c]))
    const header = ['Name', 'Email', 'Role', 'Job title', 'Department', 'Start date', 'Course', 'Required', 'Status', 'Progress %', 'Due date', 'Completed at', 'Best quiz score']
    const lines = [header.join(',')]
    for (const r of rows) for (const a of r.mine) {
      const c = courseById.get(a.course_id)
      if (!c) continue
      lines.push([r.person.name, r.person.email, ROLE_LABELS[r.person.role], r.person.job_title, r.person.department, r.person.start_date,
        c.title, c.required_for_onboarding ? 'Yes' : 'No', displayStatus(a), a.progress_percent, a.due_date, a.completed_at?.slice(0, 10), a.best_score].map(csvEscape).join(','))
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `training-completion-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(link.href)
  }

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <div className="flex items-end justify-between gap-3 flex-wrap mb-6">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>Training Management</div>
          <h1 className="text-xl md:text-2xl font-extrabold">Training Progress</h1>
          <p className="text-[13px] text-gray-400 mt-1">Track training completion, approve access and invite new employees.</p>
        </div>
        <Btn onClick={() => setShowInvite(true)} data-testid="invite-open">+ Invite employee</Btn>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 mb-5">
        <StatCard label="Employees" value={people.length} sub={`${onboarding.length} with onboarding`} color="#1a1a1a" icon="◉" />
        <StatCard label="Onboarding complete" value={`${fullyDone}/${onboarding.length}`} sub={`${completionRate}% of all trainings done`} color="#22a861" icon="✓" />
        <StatCard label="Overdue trainings" value={totalOverdue} sub="past due date" color="#D42020" icon="!" />
        <StatCard label="Access requests" value={requests.length} sub={`${invites.length} invite${invites.length === 1 ? '' : 's'} pending`} color="#7c3aed" icon="⊕" />
      </div>

      {error && <div className="mb-4 text-[13px] text-red-600 bg-red-50 rounded-lg px-3 py-2" role="alert">{error}</div>}

      {(requests.length > 0 || invites.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-5">
          <Card>
            <h2 className="text-[15px] font-bold mb-2">Access requests</h2>
            {requests.length === 0 ? <div className="text-[13px] text-gray-400 py-3">No pending requests.</div> : requests.map(r => (
              <div key={r.id} className="flex items-center gap-3 py-3 border-b border-[#e8e6e3] last:border-0" data-testid="access-request">
                <Avatar initials={r.profile?.avatar_initials ?? '?'} size="sm" color="#7c3aed" />
                <div className="flex-1 min-w-0">
                  <div className="text-[13.5px] font-semibold truncate">{r.profile?.name ?? 'Unknown user'}</div>
                  <div className="text-[11.5px] text-gray-400 truncate">{r.profile?.email} · requested {fmtShort(r.created_at)}</div>
                </div>
                <Btn size="sm" variant="secondary" disabled={busyId === r.id} onClick={() => decide(r.id, 'decline')}>Decline</Btn>
                <Btn size="sm" variant="success" disabled={busyId === r.id} onClick={() => decide(r.id, 'approve')}>Approve</Btn>
              </div>
            ))}
          </Card>
          <Card>
            <h2 className="text-[15px] font-bold mb-2">Pending invites</h2>
            {invites.length === 0 ? <div className="text-[13px] text-gray-400 py-3">No pending invites.</div> : invites.map(inv => (
              <div key={inv.id} className="flex items-center gap-3 py-3 border-b border-[#e8e6e3] last:border-0" data-testid="pending-invite">
                <div className="flex-1 min-w-0">
                  <div className="text-[13.5px] font-semibold truncate">{inv.full_name ?? inv.email}</div>
                  <div className="text-[11.5px] text-gray-400 truncate">
                    {inv.email}{inv.job_title ? ` · ${inv.job_title}` : ''}{inv.start_date ? ` · starts ${fmtShort(inv.start_date)}` : ''}
                  </div>
                </div>
                <Btn size="sm" variant="danger" disabled={busyId === inv.id} onClick={() => revokeInvite(inv.id)}>Revoke</Btn>
              </div>
            ))}
          </Card>
        </div>
      )}

      <Card className="!p-0 overflow-hidden">
        <div className="flex items-center gap-2.5 flex-wrap px-5 py-4 border-b border-[#e8e6e3]">
          <h2 className="text-[15px] font-bold mr-auto">Training completion</h2>
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search people…" className="!w-48" />
          <select value={filter} onChange={e => setFilter(e.target.value as Filter)} className="px-3 py-2 border-[1.5px] border-[#e8e6e3] rounded-lg text-[13px] bg-white">
            <option value="all">All</option><option value="overdue">Overdue</option><option value="incomplete">Onboarding incomplete</option><option value="complete">Onboarding complete</option>
          </select>
          <div className="flex rounded-lg border-[1.5px] border-[#e8e6e3] overflow-hidden text-[12.5px] font-semibold">
            {(['list', 'matrix'] as const).map(v => (
              <button key={v} onClick={() => setView(v)} className="px-3 py-1.5 cursor-pointer capitalize" style={view === v ? { background: '#1a1a1a', color: 'white' } : {}}>{v}</button>
            ))}
          </div>
          <Btn size="sm" variant="secondary" onClick={exportCsv}>Export CSV</Btn>
        </div>

        {filtered.length === 0 ? <EmptyState icon="◉" message="No people match" /> : view === 'list' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead><tr className="text-left text-[11px] uppercase tracking-wide text-gray-400 border-b border-[#e8e6e3]">
                <th className="px-5 py-2.5 font-bold">Employee</th><th className="px-3 py-2.5 font-bold">Role</th><th className="px-3 py-2.5 font-bold">Start date</th>
                <th className="px-3 py-2.5 font-bold w-56">Required trainings</th><th className="px-3 py-2.5 font-bold">Overdue</th><th className="px-5 py-2.5 font-bold">Status</th>
              </tr></thead>
              <tbody>
                {filtered.map(r => (
                  <tr key={r.person.id} className="border-b border-[#f0eeed] last:border-0 hover:bg-[#faf9f8]" data-testid="person-row">
                    <td className="px-5 py-3">
                      <Link href={`/employee/admin/people/${r.person.id}`} className="flex items-center gap-2.5 no-underline text-inherit">
                        <Avatar initials={r.person.avatar_initials} size="sm" color="#1a1a1a" />
                        <span className="min-w-0"><span className="block font-semibold hover:text-[#D42020]">{r.person.name}</span><span className="block text-[11.5px] text-gray-400">{r.person.email}</span></span>
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-gray-600">{r.person.job_title ?? ROLE_LABELS[r.person.role]}<div className="text-[11px] text-gray-400">{r.person.department ?? ROLE_LABELS[r.person.role]}</div></td>
                    <td className="px-3 py-3 text-gray-600">{fmtShort(r.person.start_date)}</td>
                    <td className="px-3 py-3">
                      {r.required ? <><div className="flex justify-between text-[11.5px] mb-1"><span className="text-gray-500">{r.requiredDone}/{r.required} done</span><span className="font-semibold">{r.pct}%</span></div><ProgressBar value={r.pct} height={5} /></> : <span className="text-gray-300">—</span>}
                    </td>
                    <td className="px-3 py-3 font-semibold" style={{ color: r.overdue ? '#b91c1c' : '#9ca3af' }}>{r.overdue || '—'}</td>
                    <td className="px-5 py-3"><span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold" style={{ background: SUMMARY_STYLE[r.status].bg, color: SUMMARY_STYLE[r.status].fg }}>{r.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto" data-testid="matrix">
            <table className="text-[12px] border-collapse">
              <thead><tr>
                <th className="sticky left-0 bg-white text-left px-5 py-2.5 text-[11px] uppercase tracking-wide text-gray-400 font-bold min-w-[200px] border-b border-[#e8e6e3]">Employee</th>
                {courses.map(c => (
                  <th key={c.id} className="px-2 py-2.5 font-semibold text-gray-600 border-b border-[#e8e6e3] min-w-[110px] max-w-[130px] align-bottom">
                    <Link href={`/employee/admin/courses/${c.id}`} className="block leading-tight hover:text-[#D42020]">{c.title}</Link>
                    {c.required_for_onboarding && <span className="text-[9.5px] font-bold uppercase" style={{ color: '#D42020' }}>Required</span>}
                  </th>
                ))}
              </tr></thead>
              <tbody>
                {filtered.map(r => (
                  <tr key={r.person.id} className="border-b border-[#f0eeed] last:border-0">
                    <td className="sticky left-0 bg-white px-5 py-2.5">
                      <Link href={`/employee/admin/people/${r.person.id}`} className="font-semibold hover:text-[#D42020]">{r.person.name}</Link>
                    </td>
                    {courses.map(c => {
                      const a = r.mine.find(x => x.course_id === c.id)
                      if (!a) return <td key={c.id} className="text-center text-gray-300" title="Not assigned">—</td>
                      const st = displayStatus(a)
                      const tip = `${c.title}: ${st}${a.completed_at ? ` on ${fmtShort(a.completed_at)}` : a.due_date ? ` · due ${fmtShort(a.due_date)}` : ''}`
                      return (
                        <td key={c.id} className="text-center px-2 py-2" title={tip}>
                          <span className="inline-flex items-center justify-center min-w-[44px] px-1.5 py-0.5 rounded-full text-[11px] font-bold" style={{ background: STATUS_STYLES[st].bg, color: STATUS_STYLES[st].fg }}>
                            {st === 'Completed' ? '✓' : st === 'Not started' ? '○' : st === 'Overdue' ? `! ${a.progress_percent}%` : `${a.progress_percent}%`}
                          </span>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex gap-4 px-5 py-3 text-[11.5px] text-gray-500 border-t border-[#e8e6e3] flex-wrap">
              {(['Completed', 'In progress', 'Not started', 'Overdue'] as const).map(s => <span key={s} className="flex items-center gap-1.5"><StatusPill status={s} /></span>)}
              <span>— not assigned</span>
            </div>
          </div>
        )}
      </Card>

      {showInvite && <InviteModal onClose={() => setShowInvite(false)} onDone={() => { setShowInvite(false); router.refresh() }} />}
    </div>
  )
}

function InviteModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({ email: '', full_name: '', job_title: '', department: '', start_date: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null)
    const res = await fetch('/api/lms/admin/invites', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
    const json = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) { setError(json.error ?? 'Invite failed'); return }
    onDone()
  }
  return (
    <Modal title="Invite employee" subtitle="Employee portal" onClose={onClose}>
      <form onSubmit={submit} className="p-7 flex flex-col gap-4">
        <p className="text-[13px] text-gray-500 -mt-1">When they sign in to the Employee Portal with this Google account, they get access and their onboarding trainings are assigned automatically.</p>
        <Field label="Google email" required><Input type="email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="new.hire@gmail.com" /></Field>
        <Field label="Full name"><Input value={form.full_name} onChange={e => setForm({ ...form, full_name: e.target.value })} placeholder="Jane Smith" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Job title"><Input value={form.job_title} onChange={e => setForm({ ...form, job_title: e.target.value })} placeholder="Designer" /></Field>
          <Field label="Department"><Input value={form.department} onChange={e => setForm({ ...form, department: e.target.value })} placeholder="Creative" /></Field>
        </div>
        <Field label="Start date"><Input type="date" value={form.start_date} onChange={e => setForm({ ...form, start_date: e.target.value })} /></Field>
        {error && <div className="text-[13px] text-red-600 bg-red-50 rounded-lg px-3 py-2" role="alert">{error}</div>}
        <div className="flex justify-end gap-2.5 pt-1">
          <Btn type="button" variant="secondary" onClick={onClose}>Cancel</Btn>
          <Btn type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send invite'}</Btn>
        </div>
      </form>
    </Modal>
  )
}
