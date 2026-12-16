'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Btn, Field, Input, Select, Textarea } from '@/components/ui/form'
import { Modal } from '@/components/ui/modal'
import { When } from '@/components/ui/when'
import { ReviewSheet, StagePill, fmtPeriod } from '@/components/performance/review-ui'
import { errorMessage } from '@/lib/lms/shared'
import { COMPETENCIES, RATING_SCALE, REVIEW_LIMITS as L, REVIEW_TEXT_FIELDS, REVIEW_TYPES, reviewStage, reviewTypeLabel } from '@/lib/performance/shared'
import type { PerformanceReview, Profile, ReviewType } from '@/types'

type Msg = { tone: 'ok' | 'err'; text: string } | null

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json?.error ?? `Request failed (${res.status})`)
  return json
}

// 1–5 rating buttons (a radio group), optionally with "Not rated".
function RatingPicker({ label, value, onChange, allowClear }: { label: string; value: number | null; onChange: (v: number | null) => void; allowClear?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {RATING_SCALE.map(r => {
        const on = value === r.value
        return (
          <button key={r.value} type="button" role="radio" aria-checked={on} aria-label={`${r.value} – ${r.label}`} title={r.label}
            onClick={() => onChange(r.value)}
            className="px-2.5 py-1.5 rounded-lg border-[1.5px] text-[12px] font-bold cursor-pointer transition-colors"
            style={on ? { background: r.color, borderColor: r.color, color: 'white' } : { background: 'white', borderColor: '#e8e6e3', color: '#4b5563' }}>
            {r.value}<span className="hidden lg:inline font-semibold"> · {r.label}</span>
          </button>
        )
      })}
      {allowClear && (
        <button type="button" role="radio" aria-checked={value == null} aria-label="Not rated" onClick={() => onChange(null)}
          className="px-2.5 py-1.5 rounded-lg border-[1.5px] text-[12px] font-semibold cursor-pointer"
          style={value == null ? { background: '#f3f4f6', borderColor: '#d1d5db', color: '#374151' } : { background: 'white', borderColor: '#e8e6e3', color: '#9ca3af' }}>
          Not rated
        </button>
      )}
    </div>
  )
}

export function ReviewEditor({ review: r, employee, canManage, reviewers, created }: {
  review: PerformanceReview; employee: Profile; canManage: boolean; reviewers: Profile[]; created: boolean
}) {
  const router = useRouter()
  const [msg, setMsg] = useState<Msg>(created ? { tone: 'ok', text: `Draft created. Add ratings and comments, then share it with ${employee.name}. Until then only HR can see it.` } : null)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(false)
  const [form, setForm] = useState({
    review_type: r.review_type, period_start: r.period_start, period_end: r.period_end, review_date: r.review_date,
    reviewer_id: r.reviewer_id ?? '', overall_rating: r.overall_rating, ratings: { ...r.ratings } as Record<string, number | null>,
    summary: r.summary ?? '', strengths: r.strengths ?? '', improvements: r.improvements ?? '', goals: r.goals ?? '',
  })
  const stage = reviewStage(r)
  const editable = canManage && r.status === 'draft'
  const firstName = employee.name.split(' ')[0]
  const canShare = !!form.overall_rating && !!form.summary.trim()

  const run = async (fn: () => Promise<unknown>, ok: string, after?: () => void) => {
    setBusy(true); setMsg(null)
    try { await fn(); setMsg({ tone: 'ok', text: ok }); after?.(); router.refresh() }
    catch (e) { setMsg({ tone: 'err', text: errorMessage(e) }) } finally { setBusy(false) }
  }
  const payload = () => ({ ...form, reviewer_id: form.reviewer_id || null })
  const save = () => run(() => call(`/api/hr/performance/${r.id}`, 'PATCH', payload()), 'Draft saved.')
  const share = () => {
    if (!confirm(`Share this review with ${employee.name}? They’ll be able to read it and acknowledge it.`)) return
    run(() => call(`/api/hr/performance/${r.id}`, 'PATCH', { ...payload(), action: 'share' }), `Review shared — ${firstName} can now see it and acknowledge it.`)
  }
  const unshare = () => {
    if (!confirm(`Return this review to draft? ${firstName} won’t be able to see it until you share it again.`)) return
    run(() => call(`/api/hr/performance/${r.id}`, 'PATCH', { action: 'unshare' }), `Returned to draft — ${firstName} can no longer see it.`)
  }
  const remove = () => {
    if (!confirm('Delete this draft review? This can’t be undone.')) return
    setBusy(true)
    call(`/api/hr/performance/${r.id}`, 'DELETE').then(() => router.push('/employee/hr/performance'))
      .catch(e => { setMsg({ tone: 'err', text: errorMessage(e) }); setBusy(false) })
  }

  const current = { ...r, ...form, reviewer_name: reviewers.find(p => p.id === form.reviewer_id)?.name ?? r.reviewer_name,
    ratings: Object.fromEntries(Object.entries(form.ratings).filter(([, v]) => v != null)) as Record<string, number> }

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <Link href="/employee/hr/performance" className="text-[12.5px] font-semibold no-underline" style={{ color: '#D42020' }}>← Performance Reviews</Link>
      <div className="flex items-end justify-between gap-3 flex-wrap mt-2 mb-5">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>{reviewTypeLabel(r.review_type)} · {fmtPeriod(r)}</div>
          <h1 className="text-xl md:text-2xl font-extrabold flex items-center gap-2 flex-wrap">{employee.name} <StagePill review={r} /></h1>
          <p className="text-[13px] text-gray-400 mt-1">
            {[employee.job_title, employee.department].filter(Boolean).join(' · ')}
            {' · '}<Link href={`/employee/hr/employees/${employee.id}`} className="font-semibold" style={{ color: '#D42020' }}>Employee record →</Link>
          </p>
        </div>
      </div>

      {msg && <div className="mb-4 text-[13px] rounded-lg px-3 py-2" role="status" style={msg.tone === 'ok' ? { background: '#f0fdf4', color: '#15803d' } : { background: '#fef2f2', color: '#b91c1c' }}>{msg.text}</div>}

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-4">
        <div className="min-w-0">
          {editable ? (
            <div className="flex flex-col gap-4" data-testid="review-form">
              <Card>
                <h2 className="text-[15px] font-bold mb-3">Details</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <Field label="Type of review" required>
                    <Select value={form.review_type} onChange={e => setForm({ ...form, review_type: e.target.value as ReviewType })} aria-label="Type of review">
                      {REVIEW_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
                    </Select>
                  </Field>
                  <Field label="Reviewer" required>
                    <Select value={form.reviewer_id} onChange={e => setForm({ ...form, reviewer_id: e.target.value })} aria-label="Reviewer">
                      {!form.reviewer_id && <option value="">Choose…</option>}
                      {reviewers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </Select>
                  </Field>
                  <Field label="Period from" required><Input type="date" value={form.period_start} onChange={e => setForm({ ...form, period_start: e.target.value })} aria-label="Period from" /></Field>
                  <Field label="Period to" required><Input type="date" value={form.period_end} onChange={e => setForm({ ...form, period_end: e.target.value })} aria-label="Period to" /></Field>
                  <Field label="Review date" required><Input type="date" value={form.review_date} onChange={e => setForm({ ...form, review_date: e.target.value })} aria-label="Review date" /></Field>
                </div>
              </Card>
              <Card>
                <h2 className="text-[15px] font-bold mb-1">Overall rating *</h2>
                <p className="text-[12px] text-gray-400 mb-3">Required before sharing.</p>
                <RatingPicker label="Overall rating" value={form.overall_rating} onChange={v => setForm({ ...form, overall_rating: v })} />
              </Card>
              <Card>
                <h2 className="text-[15px] font-bold mb-1">Competencies</h2>
                <p className="text-[12px] text-gray-400 mb-2">Optional — leave “Not rated” for anything that doesn’t apply.</p>
                {COMPETENCIES.map(c => (
                  <div key={c.id} className="py-3 border-b border-[#f0eeed] last:border-0 flex flex-col lg:flex-row lg:items-center gap-2">
                    <div className="lg:w-56 flex-shrink-0"><div className="text-[13.5px] font-semibold">{c.label}</div><div className="text-[11.5px] text-gray-400">{c.hint}</div></div>
                    <RatingPicker label={c.label} allowClear value={form.ratings[c.id] ?? null} onChange={v => setForm({ ...form, ratings: { ...form.ratings, [c.id]: v } })} />
                  </div>
                ))}
              </Card>
              <Card>
                <h2 className="text-[15px] font-bold mb-3">Comments</h2>
                <div className="flex flex-col gap-4">
                  {REVIEW_TEXT_FIELDS.map(f => (
                    <Field key={f.id} label={f.label} required={f.id === 'summary'}>
                      <Textarea rows={f.id === 'summary' ? 4 : 3} value={form[f.id]} maxLength={L.textMax} placeholder={f.placeholder} aria-label={f.label}
                        onChange={e => setForm({ ...form, [f.id]: e.target.value })} />
                    </Field>
                  ))}
                </div>
              </Card>
            </div>
          ) : <ReviewSheet review={r} />}
        </div>

        <div className="flex flex-col gap-4">
          <Card className="self-start" data-testid="review-actions">
            <h2 className="text-[15px] font-bold mb-2">Status</h2>
            <div className="mb-3"><StagePill review={r} /></div>
            {stage === 'draft' && <p className="text-[13px] text-gray-600">Only HR can see this draft. Share it once the review meeting has happened and the comments are final.</p>}
            {stage === 'awaiting_ack' && <p className="text-[13px] text-gray-600">Shared <When iso={r.shared_at!} dateOnly />. {firstName} can see it and hasn’t acknowledged it yet.</p>}
            {stage === 'acknowledged' && <p className="text-[13px] text-gray-600">{firstName} acknowledged it <When iso={r.acknowledged_at!} dateOnly />. The review is now locked.</p>}

            {editable && (
              <div className="flex flex-col gap-2 mt-4">
                <Btn disabled={busy} variant="secondary" onClick={save}>Save draft</Btn>
                <Btn disabled={busy} variant="secondary" onClick={() => setPreview(true)}>Preview as {firstName}</Btn>
                <Btn disabled={busy || !canShare} variant="success" onClick={share}>Share with {firstName}</Btn>
                {!canShare && <p className="text-[11.5px] text-gray-400">Add an overall rating and summary to share.</p>}
                <Btn disabled={busy} variant="danger" size="sm" className="mt-2" onClick={remove}>Delete draft</Btn>
              </div>
            )}
            {canManage && stage === 'awaiting_ack' && (
              <Btn disabled={busy} variant="secondary" className="mt-4 w-full" onClick={unshare}>Return to draft</Btn>
            )}
            {!canManage && <p className="text-[12px] text-gray-400 mt-3">Only a super admin can change a super admin’s review.</p>}
          </Card>
        </div>
      </div>

      {preview && (
        <Modal title={`${firstName}’s view`} subtitle="Preview · not shared yet" onClose={() => setPreview(false)} width={860}>
          <div className="p-5" style={{ background: '#f2f1ef' }}><ReviewSheet review={current} /></div>
        </Modal>
      )}
    </div>
  )
}
