'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Card, StatCard } from '@/components/ui/card'
import { Btn, EmptyState, Field, Input, Select } from '@/components/ui/form'
import { Modal } from '@/components/ui/modal'
import { Avatar } from '@/components/ui/avatar'
import { MyReviews } from '@/components/performance/my-reviews'
import { RatingBadge, StagePill, fmtPeriod } from '@/components/performance/review-ui'
import { addDays, errorMessage, fmtShort } from '@/lib/lms/shared'
import { REVIEW_STAGE_STYLES, REVIEW_TYPES, reviewStage, reviewTypeLabel, type ReviewStage } from '@/lib/performance/shared'
import type { PerformanceReview, Profile, ReviewType } from '@/types'

type Props = {
  me: Profile; tab: string; newFor: string | null; today: string
  reviews: PerformanceReview[]; myReviews: PerformanceReview[]; staff: Profile[]
}

// People this HR user may review: active staff, not themselves, and super
// admins only if they're a super admin (same rule as the API).
export const reviewable = (me: Profile, p: Profile) =>
  p.id !== me.id && p.employee_status !== 'inactive' && (p.role !== 'superadmin' || me.role === 'superadmin')

export function PerformanceClient({ me, tab, newFor, today, reviews, myReviews, staff }: Props) {
  const router = useRouter()
  // ?new=<employeeId> (from an employee record) opens the form for that person.
  const [showNew, setShowNew] = useState<string | null>(staff.some(s => s.id === newFor && reviewable(me, s)) ? newFor : null)
  const [search, setSearch] = useState('')
  const [stage, setStage] = useState<'all' | ReviewStage>('all')
  const [type, setType] = useState<'all' | ReviewType>('all')
  const byId = useMemo(() => new Map(staff.map(s => [s.id, s])), [staff])

  const rows = reviews.filter(r => {
    if (stage !== 'all' && reviewStage(r) !== stage) return false
    if (type !== 'all' && r.review_type !== type) return false
    const q = search.trim().toLowerCase()
    const p = byId.get(r.employee_id)
    return !q || `${p?.name ?? ''} ${p?.job_title ?? ''} ${p?.department ?? ''} ${r.reviewer_name}`.toLowerCase().includes(q)
  })

  // Active staff this HR user can review with no shared review dated in the
  // last 12 months and no draft already in progress.
  const yearAgo = addDays(today, -365)
  const covered = new Set(reviews.filter(r => r.status === 'draft' || r.review_date >= yearAgo).map(r => r.employee_id))
  const due = staff.filter(p => reviewable(me, p) && !covered.has(p.id))
  const thisYear = today.slice(0, 4)

  const tabs = [{ id: 'all', label: 'All reviews' }, { id: 'my', label: 'My reviews', count: myReviews.filter(r => reviewStage(r) === 'awaiting_ack').length }]
  const selectClass = 'px-3 py-2 border-[1.5px] border-[#e8e6e3] rounded-lg text-[13px] bg-white'

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <div className="flex items-end justify-between gap-3 flex-wrap mb-5">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>HR Management</div>
          <h1 className="text-xl md:text-2xl font-extrabold">Performance Reviews</h1>
          <p className="text-[13px] text-gray-400 mt-1">Record performance evaluations. Employees see a review once you share it, and acknowledge it with their comments.</p>
        </div>
        <Btn onClick={() => setShowNew('')} data-testid="review-new">+ New review</Btn>
      </div>

      <div className="flex gap-2 mb-5 flex-wrap">
        {tabs.map(t => (
          <Link key={t.id} href={`/employee/hr/performance${t.id === 'my' ? '?tab=my' : ''}`} data-testid={`review-tab-${t.id}`}
            className="px-4 py-1.5 rounded-full text-[13px] font-semibold border no-underline"
            style={tab === t.id ? { background: '#D42020', color: 'white', borderColor: '#D42020' } : { background: 'white', color: '#374151', borderColor: '#e8e6e3' }}>
            {t.label}{t.count ? <span className="ml-1.5 px-1.5 rounded-full text-[11px]" style={{ background: tab === t.id ? 'rgba(255,255,255,.25)' : '#fef3c7', color: tab === t.id ? 'white' : '#b45309' }}>{t.count}</span> : null}
          </Link>
        ))}
      </div>

      {tab === 'my' ? <MyReviews reviews={myReviews} /> : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 mb-5">
            <StatCard label="Drafts" value={reviews.filter(r => r.status === 'draft').length} sub="not visible to employees yet" color="#4b5563" icon="✎" />
            <StatCard label="Awaiting acknowledgement" value={reviews.filter(r => reviewStage(r) === 'awaiting_ack').length} sub="shared, not yet acknowledged" color="#b45309" icon="◔" />
            <StatCard label="Acknowledged" value={reviews.filter(r => reviewStage(r) === 'acknowledged' && r.review_date.startsWith(thisYear)).length} sub={`reviews dated ${thisYear}`} color="#15803d" icon="✓" />
            <StatCard label="Due for review" value={due.length} sub="no review in 12 months or in progress" color="#D42020" icon="★" />
          </div>

          <Card className="!p-0 overflow-hidden">
            <div className="flex items-center gap-2.5 flex-wrap px-5 py-4 border-b border-[#e8e6e3]">
              <h2 className="text-[15px] font-bold mr-auto">Reviews <span className="text-gray-400 font-semibold">{rows.length}</span></h2>
              <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search employee, reviewer…" className="!w-52" aria-label="Search reviews" />
              <select aria-label="Type filter" value={type} onChange={e => setType(e.target.value as typeof type)} className={selectClass}>
                <option value="all">All types</option>{REVIEW_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
              <select aria-label="Stage filter" value={stage} onChange={e => setStage(e.target.value as typeof stage)} className={selectClass}>
                <option value="all">All stages</option>{Object.entries(REVIEW_STAGE_STYLES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            {rows.length === 0 ? <EmptyState icon="★" message={reviews.length ? 'No matching reviews' : 'No performance reviews yet'} sub={reviews.length ? undefined : 'Use “New review” to record one.'} /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-[13px]">
                  <thead><tr className="text-left text-[11px] uppercase tracking-wide text-gray-400 border-b border-[#e8e6e3]">
                    <th className="px-5 py-2.5 font-bold">Employee</th><th className="px-3 py-2.5 font-bold">Review</th><th className="px-3 py-2.5 font-bold">Review date</th>
                    <th className="px-3 py-2.5 font-bold">Reviewer</th><th className="px-3 py-2.5 font-bold">Overall</th><th className="px-5 py-2.5 font-bold">Stage</th>
                  </tr></thead>
                  <tbody>
                    {rows.map(r => {
                      const p = byId.get(r.employee_id)
                      return (
                        <tr key={r.id} className="border-b border-[#f0eeed] last:border-0 hover:bg-[#faf9f8] cursor-pointer" data-testid="review-row"
                          onClick={() => router.push(`/employee/hr/performance/${r.id}`)}>
                          <td className="px-5 py-3">
                            <Link href={`/employee/hr/performance/${r.id}`} className="flex items-center gap-2.5 no-underline text-inherit" onClick={e => e.stopPropagation()}>
                              <Avatar initials={p?.avatar_initials ?? '?'} size="sm" color={p?.employee_status === 'inactive' ? '#c4c4c4' : '#1a1a1a'} />
                              <span><span className="block font-semibold">{p?.name ?? 'Unknown'}</span><span className="block text-[11.5px] text-gray-400">{p?.job_title ?? ''}</span></span>
                            </Link>
                          </td>
                          <td className="px-3 py-3"><div className="font-semibold">{reviewTypeLabel(r.review_type)}</div><div className="text-[11.5px] text-gray-400">{fmtPeriod(r)}</div></td>
                          <td className="px-3 py-3 text-gray-600 whitespace-nowrap">{fmtShort(r.review_date)}</td>
                          <td className="px-3 py-3 text-gray-600">{r.reviewer_name}</td>
                          <td className="px-3 py-3"><RatingBadge value={r.overall_rating} /></td>
                          <td className="px-5 py-3"><StagePill review={r} /></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {due.length > 0 && (
            <Card className="mt-5" data-testid="due-for-review">
              <h2 className="text-[15px] font-bold mb-1">Due for review</h2>
              <p className="text-[12px] text-gray-400 mb-2">Active staff with no review in the last 12 months and none in progress.</p>
              <div className="flex flex-wrap gap-2">
                {due.map(p => (
                  <button key={p.id} onClick={() => setShowNew(p.id)} className="px-3 py-1.5 rounded-full border border-[#e8e6e3] text-[12.5px] font-semibold hover:border-[#D42020] cursor-pointer bg-white">
                    {p.name} <span className="text-gray-400 font-normal">· start review</span>
                  </button>
                ))}
              </div>
            </Card>
          )}
        </>
      )}

      {showNew !== null && <NewReviewModal me={me} staff={staff} today={today} employeeId={showNew} onClose={() => setShowNew(null)} />}
    </div>
  )
}

function NewReviewModal({ me, staff, today, employeeId, onClose }: { me: Profile; staff: Profile[]; today: string; employeeId: string; onClose: () => void }) {
  const router = useRouter()
  const candidates = staff.filter(p => reviewable(me, p))
  const defaultReviewer = (id: string) => {
    const m = staff.find(p => p.id === id)?.manager_id
    return m && m !== id ? m : me.id
  }
  const [form, setForm] = useState({
    employee_id: employeeId, review_type: 'quarterly' as ReviewType,
    period_start: addDays(today, -90), period_end: today, review_date: today,
    reviewer_id: employeeId ? defaultReviewer(employeeId) : me.id,
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const reviewers = staff.filter(p => p.employee_status !== 'inactive' && p.id !== form.employee_id)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null)
    try {
      const res = await fetch('/api/hr/performance', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json?.error ?? `Request failed (${res.status})`)
      router.push(`/employee/hr/performance/${json.review.id}?created=1`)
    } catch (err) { setError(errorMessage(err)); setBusy(false) }
  }

  return (
    <Modal title="New performance review" subtitle="Saved as a draft · only HR can see it" onClose={onClose}>
      <form onSubmit={submit} className="p-7 flex flex-col gap-4" data-testid="review-new-form">
        <Field label="Employee" required>
          <Select required value={form.employee_id} aria-label="Employee"
            onChange={e => setForm({ ...form, employee_id: e.target.value, reviewer_id: e.target.value ? defaultReviewer(e.target.value) : form.reviewer_id })}>
            <option value="" disabled>Choose an employee…</option>
            {candidates.map(p => <option key={p.id} value={p.id}>{p.name}{p.job_title ? ` — ${p.job_title}` : ''}</option>)}
          </Select>
        </Field>
        <Field label="Type of review" required>
          <Select value={form.review_type} onChange={e => setForm({ ...form, review_type: e.target.value as ReviewType })} aria-label="Type of review">
            {REVIEW_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Period from" required><Input type="date" value={form.period_start} onChange={e => setForm({ ...form, period_start: e.target.value })} aria-label="Period from" /></Field>
          <Field label="Period to" required><Input type="date" value={form.period_end} min={form.period_start} onChange={e => setForm({ ...form, period_end: e.target.value })} aria-label="Period to" /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Review date" required><Input type="date" value={form.review_date} onChange={e => setForm({ ...form, review_date: e.target.value })} aria-label="Review date" /></Field>
          <Field label="Reviewer" required>
            <Select value={form.reviewer_id} onChange={e => setForm({ ...form, reviewer_id: e.target.value })} aria-label="Reviewer">
              {reviewers.map(p => <option key={p.id} value={p.id}>{p.name}{p.id === me.id ? ' (you)' : ''}</option>)}
            </Select>
          </Field>
        </div>
        <p className="text-[12px] text-gray-400 -mt-1">The reviewer is who conducted the review — usually the employee’s manager. You’ll add ratings and comments next.</p>
        {error && <div className="text-[13px] text-red-600 bg-red-50 rounded-lg px-3 py-2" role="alert">{error}</div>}
        <div className="flex justify-end gap-2.5 pt-1">
          <Btn type="button" variant="secondary" onClick={onClose}>Cancel</Btn>
          <Btn type="submit" disabled={busy || !form.employee_id || !form.reviewer_id || form.period_end < form.period_start}>{busy ? 'Creating…' : 'Create draft'}</Btn>
        </div>
      </form>
    </Modal>
  )
}
