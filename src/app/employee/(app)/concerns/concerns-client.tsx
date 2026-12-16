'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Card, StatCard } from '@/components/ui/card'
import { Btn, EmptyState, Field, Input, Select, Textarea } from '@/components/ui/form'
import { Modal } from '@/components/ui/modal'
import { errorMessage } from '@/lib/lms/shared'
import { CONCERN_CATEGORIES, CONCERN_LIMITS as L, CONCERN_STATUS_STYLES, categoryLabel, concernRef, isOpenConcern } from '@/lib/concerns/shared'
import type { ConcernCategory, EmployeeConcern } from '@/types'
import { ConcernStatusPill, UrgentTag, When } from './concern-ui'

type Colleague = { id: string; name: string; job_title: string | null; department: string | null }

type Props = {
  meId: string; isHr: boolean; tab: string
  concerns: EmployeeConcern[]; colleagues: Colleague[]; staffNames: Record<string, string>
}

export function ConcernsClient({ meId, isHr, tab, concerns, colleagues, staffNames }: Props) {
  const [showReport, setShowReport] = useState(false)
  const mine = concerns.filter(c => c.reporter_id === meId)
  // HR's own reports are handled by someone else, so they only appear under "My reports".
  const handled = concerns.filter(c => c.reporter_id !== meId)
  const open = handled.filter(isOpenConcern)

  const tabs = isHr ? [
    { id: 'inbox', label: 'Inbox', count: handled.filter(c => c.status === 'new').length },
    { id: 'all', label: 'All concerns' },
    { id: 'my', label: 'My reports' },
  ] : []

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <div className="flex items-end justify-between gap-3 flex-wrap mb-5">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>{isHr ? 'HR · Concerns' : 'Support'}</div>
          <h1 className="text-xl md:text-2xl font-extrabold">{isHr ? 'Employee Concerns' : 'Report a Concern'}</h1>
          <p className="text-[13px] text-gray-400 mt-1">
            {isHr ? 'Confidential reports from employees. Reports about you are handled by another HR team member and don’t appear here.'
              : 'Raise a work-related concern with HR, confidentially. Only the HR team can see what you send.'}
          </p>
        </div>
        <Btn onClick={() => setShowReport(true)} data-testid="report-concern-open">+ Report a concern</Btn>
      </div>

      {tabs.length > 0 && (
        <div className="flex gap-2 mb-5 flex-wrap">
          {tabs.map(t => (
            <Link key={t.id} href={`/employee/concerns?tab=${t.id}`} data-testid={`concern-tab-${t.id}`}
              className="px-4 py-1.5 rounded-full text-[13px] font-semibold border no-underline"
              style={tab === t.id ? { background: '#D42020', color: 'white', borderColor: '#D42020' } : { background: 'white', color: '#374151', borderColor: '#e8e6e3' }}>
              {t.label}{t.count ? <span className="ml-1.5 px-1.5 rounded-full text-[11px]" style={{ background: tab === t.id ? 'rgba(255,255,255,.25)' : '#fef3c7', color: tab === t.id ? 'white' : '#b45309' }}>{t.count}</span> : null}
            </Link>
          ))}
        </div>
      )}

      {tab === 'my' && <MyReports concerns={mine} onReport={() => setShowReport(true)} />}
      {tab === 'inbox' && isHr && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 mb-5">
            <StatCard label="New" value={handled.filter(c => c.status === 'new').length} sub="waiting to be picked up" color="#b45309" icon="✉" />
            <StatCard label="In review" value={handled.filter(c => c.status === 'in_review').length} sub="being handled" color="#1d4ed8" icon="◔" />
            <StatCard label="Urgent" value={open.filter(c => c.urgent).length} sub="open and flagged urgent" color="#D42020" icon="!" />
            <StatCard label="Resolved" value={handled.filter(c => c.status === 'resolved').length} sub="all time" color="#15803d" icon="✓" />
          </div>
          <ConcernTable title="Open concerns" rows={sortOpen(open)} staffNames={staffNames} empty="No open concerns — nothing waiting for HR." />
        </>
      )}
      {tab === 'all' && isHr && <AllConcerns concerns={handled} staffNames={staffNames} />}

      {showReport && <ReportConcernModal colleagues={colleagues} onClose={() => setShowReport(false)} />}
    </div>
  )
}

// Urgent first, then new before in review, then oldest first (FIFO).
function sortOpen(rows: EmployeeConcern[]) {
  return [...rows].sort((a, b) => Number(b.urgent) - Number(a.urgent)
    || (a.status === b.status ? 0 : a.status === 'new' ? -1 : 1)
    || a.created_at.localeCompare(b.created_at))
}

// ── HR: tables ──────────────────────────────────────────────────────────────

function ConcernTable({ title, rows, staffNames, empty, toolbar }: {
  title: string; rows: EmployeeConcern[]; staffNames: Record<string, string>; empty: string; toolbar?: React.ReactNode
}) {
  const router = useRouter()
  return (
    <Card className="!p-0 overflow-hidden">
      <div className="flex items-center gap-2.5 flex-wrap px-5 py-4 border-b border-[#e8e6e3]">
        <h2 className="text-[15px] font-bold mr-auto">{title} <span className="text-gray-400 font-semibold">{rows.length}</span></h2>
        {toolbar}
      </div>
      {rows.length === 0 ? <EmptyState icon="⚑" message={empty} /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead><tr className="text-left text-[11px] uppercase tracking-wide text-gray-400 border-b border-[#e8e6e3]">
              <th className="px-5 py-2.5 font-bold">Concern</th><th className="px-3 py-2.5 font-bold">About</th><th className="px-3 py-2.5 font-bold">Reported by</th>
              <th className="px-3 py-2.5 font-bold">Submitted</th><th className="px-3 py-2.5 font-bold">Assigned to</th><th className="px-5 py-2.5 font-bold">Status</th>
            </tr></thead>
            <tbody>
              {rows.map(c => (
                <tr key={c.id} className="border-b border-[#f0eeed] last:border-0 hover:bg-[#faf9f8] cursor-pointer" data-testid="concern-row"
                  onClick={() => router.push(`/employee/concerns/${c.id}`)}>
                  <td className="px-5 py-3">
                    <Link href={`/employee/concerns/${c.id}`} className="no-underline text-inherit" onClick={e => e.stopPropagation()}>
                      <span className="block font-semibold">{categoryLabel(c.category)} {c.urgent && <UrgentTag />}</span>
                      <span className="block text-[11.5px] text-gray-400">{concernRef(c.ref_no)}</span>
                    </Link>
                  </td>
                  <td className="px-3 py-3 text-gray-600">{c.subject_name ?? <span className="text-gray-300">—</span>}</td>
                  <td className="px-3 py-3 text-gray-600">{c.reporter_name}{!c.reporter_id && <div className="text-[11px] text-gray-400">account deleted</div>}</td>
                  <td className="px-3 py-3 text-gray-600 whitespace-nowrap"><When iso={c.created_at} dateOnly /></td>
                  <td className="px-3 py-3 text-gray-600">{c.assigned_to ? staffNames[c.assigned_to] ?? '—' : <span className="text-gray-300">Unassigned</span>}</td>
                  <td className="px-5 py-3"><ConcernStatusPill status={c.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

function AllConcerns({ concerns, staffNames }: { concerns: EmployeeConcern[]; staffNames: Record<string, string> }) {
  const [status, setStatus] = useState('all')
  const [category, setCategory] = useState('all')
  const [search, setSearch] = useState('')
  const rows = concerns.filter(c => {
    if (status !== 'all' && c.status !== status) return false
    if (category !== 'all' && c.category !== category) return false
    const q = search.trim().toLowerCase()
    return !q || `${concernRef(c.ref_no)} ${c.reporter_name} ${c.subject_name ?? ''} ${c.description}`.toLowerCase().includes(q)
  })
  const selectClass = 'px-3 py-2 border-[1.5px] border-[#e8e6e3] rounded-lg text-[13px] bg-white'
  return (
    <ConcernTable title="All concerns" rows={rows} staffNames={staffNames} empty="No matching concerns" toolbar={<>
      <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search ref, name, details…" className="!w-52" aria-label="Search concerns" />
      <select aria-label="Category filter" value={category} onChange={e => setCategory(e.target.value)} className={selectClass}>
        <option value="all">All categories</option>{CONCERN_CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select>
      <select aria-label="Status filter" value={status} onChange={e => setStatus(e.target.value)} className={selectClass}>
        <option value="all">All statuses</option>{Object.entries(CONCERN_STATUS_STYLES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
      </select>
    </>} />
  )
}

// ── Employee: my reports ────────────────────────────────────────────────────

function MyReports({ concerns, onReport }: { concerns: EmployeeConcern[]; onReport: () => void }) {
  const router = useRouter()
  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-4">
      <Card className="!p-0 overflow-hidden self-start">
        <div className="px-5 py-4 border-b border-[#e8e6e3]"><h2 className="text-[15px] font-bold">My reports</h2></div>
        {concerns.length === 0 ? (
          <div className="pb-6 text-center">
            <EmptyState icon="⚑" message="You haven’t reported any concerns" sub="If something at work doesn’t feel right, you can tell HR here." />
            <Btn variant="secondary" onClick={onReport}>Report a concern</Btn>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead><tr className="text-left text-[11px] uppercase tracking-wide text-gray-400 border-b border-[#e8e6e3]">
                <th className="px-5 py-2.5 font-bold">Concern</th><th className="px-3 py-2.5 font-bold">About</th><th className="px-3 py-2.5 font-bold">Submitted</th>
                <th className="px-3 py-2.5 font-bold">Last update</th><th className="px-5 py-2.5 font-bold">Status</th>
              </tr></thead>
              <tbody>
                {concerns.map(c => (
                  <tr key={c.id} className="border-b border-[#f0eeed] last:border-0 hover:bg-[#faf9f8] cursor-pointer" data-testid="my-concern-row"
                    onClick={() => router.push(`/employee/concerns/${c.id}`)}>
                    <td className="px-5 py-3">
                      <Link href={`/employee/concerns/${c.id}`} className="no-underline text-inherit" onClick={e => e.stopPropagation()}>
                        <span className="block font-semibold">{categoryLabel(c.category)} {c.urgent && <UrgentTag />}</span>
                        <span className="block text-[11.5px] text-gray-400">{concernRef(c.ref_no)}</span>
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-gray-600">{c.subject_name ?? <span className="text-gray-300">—</span>}</td>
                    <td className="px-3 py-3 text-gray-600 whitespace-nowrap"><When iso={c.created_at} dateOnly /></td>
                    <td className="px-3 py-3 text-gray-600 whitespace-nowrap"><When iso={c.updated_at} dateOnly /></td>
                    <td className="px-5 py-3"><ConcernStatusPill status={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <HowItWorks />
    </div>
  )
}

function HowItWorks() {
  return (
    <Card className="self-start" data-testid="concern-how-it-works">
      <h2 className="text-[15px] font-bold mb-2">How it works</h2>
      <ol className="text-[13px] text-gray-600 flex flex-col gap-2 list-decimal pl-4">
        <li>Your report goes straight to the HR team. Your manager and the person you name <b>can’t</b> see it.</li>
        <li>If your report is about someone in HR, they’re excluded from it and another HR team member or an administrator handles it.</li>
        <li>HR reviews it and may message you here with questions. You’ll see every update on the report.</li>
        <li>When HR closes it, they’ll share the outcome with you. You can withdraw a report while it’s still open.</li>
      </ol>
      <div className="mt-4 rounded-lg px-3 py-2.5 text-[12.5px]" style={{ background: '#fef2f2', color: '#991b1b' }}>
        <b>In an emergency</b>, or if someone is in immediate danger, call <b>000</b> first.
      </div>
    </Card>
  )
}

// ── Report form ─────────────────────────────────────────────────────────────

const OTHER = '__other'
// Today's date in the browser's timezone (todayISO() is the UTC date).
const localToday = () => new Date().toLocaleDateString('en-CA')

function ReportConcernModal({ colleagues, onClose }: { colleagues: Colleague[]; onClose: () => void }) {
  const router = useRouter()
  const [form, setForm] = useState({ category: '' as ConcernCategory | '', subject: '', subject_name: '', incident_date: '', description: '', witnesses: '', urgent: false })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const category = useMemo(() => CONCERN_CATEGORIES.find(c => c.id === form.category), [form.category])
  const descLen = form.description.trim().length
  const valid = !!form.category && descLen >= L.descriptionMin && descLen <= L.descriptionMax && (form.subject !== OTHER || !!form.subject_name.trim())

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null)
    try {
      const res = await fetch('/api/concerns', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: form.category,
          subject_user_id: form.subject && form.subject !== OTHER ? form.subject : null,
          subject_name: form.subject === OTHER ? form.subject_name : null,
          incident_date: form.incident_date || null,
          description: form.description,
          witnesses: form.witnesses,
          urgent: form.urgent,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json?.error ?? `Request failed (${res.status})`)
      router.push(`/employee/concerns/${json.concern.id}?submitted=1`)
    } catch (err) { setError(errorMessage(err)); setBusy(false) }
  }

  return (
    <Modal title="Report a concern" subtitle="Confidential · sent to HR" onClose={onClose} width={620}>
      <form onSubmit={submit} className="p-7 flex flex-col gap-4" data-testid="report-concern-form">
        <div className="rounded-xl px-4 py-3 text-[12.5px] leading-relaxed" style={{ background: '#f5f3ff', color: '#4c1d95' }}>
          Only the HR team can see this report. The person you name won’t be told about it or be able to see it, and HR members named in a report are excluded from it.
        </div>
        <Field label="What is this about?" required>
          <Select required value={form.category} onChange={e => setForm({ ...form, category: e.target.value as ConcernCategory })} aria-label="Category">
            <option value="" disabled>Choose a category…</option>
            {CONCERN_CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
          </Select>
          {category && <div className="text-[12px] text-gray-400 mt-1">{category.hint}</div>}
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px] gap-3">
          <Field label="Who is it about?">
            <Select value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} aria-label="Person involved">
              <option value="">No one in particular / prefer not to say</option>
              {colleagues.map(c => <option key={c.id} value={c.id}>{c.name}{c.job_title ? ` — ${c.job_title}` : ''}</option>)}
              <option value={OTHER}>Someone not on this list…</option>
            </Select>
          </Field>
          <Field label="When did it happen?">
            <Input type="date" max={localToday()} value={form.incident_date} onChange={e => setForm({ ...form, incident_date: e.target.value })} aria-label="Date it happened" />
          </Field>
        </div>
        {form.subject === OTHER && (
          <Field label="Their name or role" required>
            <Input value={form.subject_name} maxLength={L.nameMax} onChange={e => setForm({ ...form, subject_name: e.target.value })}
              placeholder="e.g. a client contact, contractor or visitor" aria-label="Their name or role" />
          </Field>
        )}
        <Field label="What happened?" required>
          <Textarea rows={6} value={form.description} maxLength={L.descriptionMax} onChange={e => setForm({ ...form, description: e.target.value })} aria-label="What happened"
            placeholder="Describe what happened, where, and how it affected you or others. Include dates and anything you were told or shown." />
          <div className="text-[11.5px] mt-1 flex justify-between" style={{ color: descLen && descLen < L.descriptionMin ? '#b45309' : '#9ca3af' }}>
            <span>{descLen && descLen < L.descriptionMin ? `At least ${L.descriptionMin} characters` : 'Stick to the facts as you know them.'}</span>
            <span>{descLen}/{L.descriptionMax}</span>
          </div>
        </Field>
        <Field label="Witnesses or evidence">
          <Input value={form.witnesses} maxLength={L.textMax} onChange={e => setForm({ ...form, witnesses: e.target.value })} aria-label="Witnesses or evidence"
            placeholder="Optional — anyone who saw it, or where messages / documents can be found" />
        </Field>
        <label className="flex items-start gap-2.5 text-[13px] cursor-pointer rounded-xl border border-[#e8e6e3] px-4 py-3">
          <input type="checkbox" className="mt-0.5" checked={form.urgent} onChange={e => setForm({ ...form, urgent: e.target.checked })} aria-label="Urgent" />
          <span><b>This is urgent.</b> <span className="text-gray-500">Someone’s safety or wellbeing is at risk, or it needs attention today. If anyone is in immediate danger, call 000 first.</span></span>
        </label>
        {error && <div className="text-[13px] text-red-600 bg-red-50 rounded-lg px-3 py-2" role="alert">{error}</div>}
        <div className="flex justify-end gap-2.5 pt-1">
          <Btn type="button" variant="secondary" onClick={onClose}>Cancel</Btn>
          <Btn type="submit" disabled={busy || !valid}>{busy ? 'Sending…' : 'Send to HR'}</Btn>
        </div>
      </form>
    </Modal>
  )
}
