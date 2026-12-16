'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Btn, EmptyState, Field, Input, Select, Textarea } from '@/components/ui/form'
import { Modal } from '@/components/ui/modal'
import { Avatar } from '@/components/ui/avatar'
import { LeaveCreditCards } from '@/components/leave/credit-cards'
import { countryName } from '@/lib/countries'
import { HOLIDAYS_PATH } from '@/lib/settings'
import { errorMessage, fmtShort, todayISO, addDays } from '@/lib/lms/shared'
import { countLeaveDays, fmtDays, fmtRange, LEAVE_STATUS_STYLES, summarizeBalance, type HalfDay } from '@/lib/leave/shared'
import type { LeaveBalance, LeaveRequest, LeaveType, Profile, PublicHoliday } from '@/types'

type Props = {
  me: Profile; isHr: boolean; tab: string; year: number
  types: LeaveType[]; balances: LeaveBalance[]; requests: LeaveRequest[]
  holidays: PublicHoliday[]   // the viewer's own country's
  employees: Profile[]
}

async function api(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json?.error ?? `Request failed (${res.status})`)
  return json
}

function StatusPill({ status }: { status: string }) {
  const s = LEAVE_STATUS_STYLES[status] ?? LEAVE_STATUS_STYLES.cancelled
  return <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap" style={{ background: s.bg, color: s.fg }}>{s.label}</span>
}

function TypeTag({ type }: { type?: LeaveType }) {
  if (!type) return null
  return (
    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold whitespace-nowrap">
      <span className="w-2 h-2 rounded-full" style={{ background: type.color }} />{type.name}
    </span>
  )
}

function Notice({ msg }: { msg: { tone: 'ok' | 'err'; text: string } | null }) {
  if (!msg) return null
  return <div className="mb-4 text-[13px] rounded-lg px-3 py-2" role="status" style={msg.tone === 'ok' ? { background: '#f0fdf4', color: '#15803d' } : { background: '#fef2f2', color: '#b91c1c' }}>{msg.text}</div>
}

export function LeaveClient(props: Props) {
  const { me, isHr, tab, year, types, balances, requests, holidays } = props
  const router = useRouter()
  const [showFile, setShowFile] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  const typeById = useMemo(() => new Map(types.map(t => [t.id, t])), [types])
  const pending = requests.filter(r => r.status === 'pending')
  // Only the holidays of my own country count towards my leave.
  const myHolidays = useMemo(() => holidays.filter(h => !!me.country_code && h.country_code === me.country_code), [holidays, me.country_code])

  const tabs = isHr ? [
    { id: 'approvals', label: `Approvals`, count: pending.length },
    { id: 'all', label: 'All requests' },
    { id: 'credits', label: 'Leave credits' },
    { id: 'my', label: 'My leave' },
  ] : []

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <div className="flex items-end justify-between gap-3 flex-wrap mb-5">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>{isHr ? 'HR · Leave' : 'Time off'}</div>
          <h1 className="text-xl md:text-2xl font-extrabold">{isHr ? 'Leave Management' : 'My Leave'}</h1>
          <p className="text-[13px] text-gray-400 mt-1">
            {isHr ? <>Review leave applications and manage credits. Public holidays are in <Link href={HOLIDAYS_PATH} className="font-semibold underline">Company Settings</Link>.</> : 'File leave and keep track of your leave credits.'}
          </p>
        </div>
        <Btn onClick={() => setShowFile(true)} data-testid="file-leave-open">+ File leave</Btn>
      </div>

      {tabs.length > 0 && (
        <div className="flex gap-2 mb-5 flex-wrap">
          {tabs.map(t => (
            <Link key={t.id} href={`/employee/leave?tab=${t.id}`} data-testid={`leave-tab-${t.id}`}
              className="px-4 py-1.5 rounded-full text-[13px] font-semibold border no-underline"
              style={tab === t.id ? { background: '#D42020', color: 'white', borderColor: '#D42020' } : { background: 'white', color: '#374151', borderColor: '#e8e6e3' }}>
              {t.label}{t.count ? <span className="ml-1.5 px-1.5 rounded-full text-[11px]" style={{ background: tab === t.id ? 'rgba(255,255,255,.25)' : '#fef3c7', color: tab === t.id ? 'white' : '#b45309' }}>{t.count}</span> : null}
            </Link>
          ))}
        </div>
      )}

      <Notice msg={msg} />

      {tab === 'my' && <MyLeave {...props} holidays={myHolidays} typeById={typeById} onMsg={setMsg} />}
      {tab === 'approvals' && isHr && <Approvals {...props} typeById={typeById} onMsg={setMsg} />}
      {tab === 'all' && isHr && <AllRequests {...props} typeById={typeById} onMsg={setMsg} />}
      {tab === 'credits' && isHr && <Credits {...props} onMsg={setMsg} />}

      {showFile && (
        <FileLeaveModal me={me} year={year} types={types} balances={balances.filter(b => b.user_id === me.id)}
          requests={requests.filter(r => r.user_id === me.id)} holidays={myHolidays}
          onClose={() => setShowFile(false)}
          onDone={() => {
            setShowFile(false)
            setMsg({ tone: 'ok', text: 'Leave request submitted — HR will review it.' })
            if (tab !== 'my') router.push('/employee/leave?tab=my')
            router.refresh()
          }} />
      )}
    </div>
  )
}

// ── Employee: credits + my requests ─────────────────────────────────────────

type Sub = Props & { typeById: Map<string, LeaveType>; onMsg: (m: { tone: 'ok' | 'err'; text: string } | null) => void }

function MyLeave({ me, isHr, year, types, balances, requests, holidays, typeById, onMsg }: Sub) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const mine = requests.filter(r => r.user_id === me.id)
  const today = todayISO()
  const summaries = types.map(t => summarizeBalance(t, balances.find(b => b.user_id === me.id && b.leave_type_id === t.id) ?? null, mine, year))
  const upcomingHolidays = holidays.filter(h => h.date >= today).slice(0, 5)

  const cancel = async (r: LeaveRequest) => {
    if (!confirm(`Cancel your ${typeById.get(r.leave_type_id)?.name ?? 'leave'} on ${fmtRange(r.start_date, r.end_date, r.half_day)}?`)) return
    setBusy(r.id); onMsg(null)
    try { await api(`/api/leave/requests/${r.id}/cancel`, 'POST'); onMsg({ tone: 'ok', text: 'Leave request cancelled.' }); router.refresh() }
    catch (e) { onMsg({ tone: 'err', text: errorMessage(e) }) } finally { setBusy(null) }
  }

  return (
    <>
      <div className="flex items-baseline justify-between mb-3">
        <h2 className="text-[13px] font-bold uppercase tracking-[1px] text-gray-500">My leave credits · {year}</h2>
      </div>
      <LeaveCreditCards summaries={summaries} />

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_300px] gap-4">
        <Card className="!p-0 overflow-hidden">
          <div className="px-5 py-4 border-b border-[#e8e6e3]"><h2 className="text-[15px] font-bold">My leave requests</h2></div>
          {mine.length === 0 ? <EmptyState icon="◷" message="No leave filed yet" sub="Use “File leave” to request time off." /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead><tr className="text-left text-[11px] uppercase tracking-wide text-gray-400 border-b border-[#e8e6e3]">
                  <th className="px-5 py-2.5 font-bold">Dates</th><th className="px-3 py-2.5 font-bold">Type</th><th className="px-3 py-2.5 font-bold">Days</th>
                  <th className="px-3 py-2.5 font-bold">Status</th><th className="px-3 py-2.5 font-bold">HR note</th><th className="px-5 py-2.5" />
                </tr></thead>
                <tbody>
                  {mine.map(r => {
                    const canCancel = r.status === 'pending' || (r.status === 'approved' && r.start_date > today)
                    return (
                      <tr key={r.id} className="border-b border-[#f0eeed] last:border-0" data-testid="my-leave-row">
                        <td className="px-5 py-3"><div className="font-semibold">{fmtRange(r.start_date, r.end_date, r.half_day)}</div>
                          <div className="text-[11.5px] text-gray-400">Filed {fmtShort(r.created_at)}{r.reason ? ` · ${r.reason}` : ''}</div></td>
                        <td className="px-3 py-3"><TypeTag type={typeById.get(r.leave_type_id)} /></td>
                        <td className="px-3 py-3 font-semibold">{Number(r.days)}</td>
                        <td className="px-3 py-3"><StatusPill status={r.status} /></td>
                        <td className="px-3 py-3 text-gray-500 text-[12.5px] max-w-[220px]">{r.review_note ?? '—'}</td>
                        <td className="px-5 py-3 text-right">
                          {canCancel && <button disabled={busy === r.id} onClick={() => cancel(r)} className="text-[12.5px] font-semibold cursor-pointer" style={{ color: '#D42020' }}>Cancel</button>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <Card className="self-start" data-testid="my-holidays">
          <h2 className="text-[15px] font-bold">Upcoming public holidays</h2>
          <div className="text-[12px] text-gray-400 mb-2">{me.country_code ? countryName(me.country_code) : 'Country not set'}</div>
          {!me.country_code ? <div className="text-[13px] text-amber-700">HR hasn’t set your country yet, so public holidays aren’t excluded from your leave. Ask HR to update your record.</div>
            : upcomingHolidays.length === 0 ? <div className="text-[13px] text-gray-400">None scheduled.</div> : upcomingHolidays.map(h => (
            <div key={h.date} className="flex justify-between gap-3 py-2 border-b border-[#f0eeed] last:border-0 text-[13px]">
              <span className="font-semibold">{h.name}</span><span className="text-gray-500 whitespace-nowrap">{fmtRange(h.date, h.date)}</span>
            </div>
          ))}
          <p className="text-[11.5px] text-gray-400 mt-3">{me.country_code ? 'Weekends and public holidays aren’t deducted from your leave.' : 'Weekends aren’t deducted from your leave.'}</p>
          {isHr && <Link href={HOLIDAYS_PATH} className="block text-[12px] font-semibold mt-2" style={{ color: '#D42020' }}>Manage public holidays →</Link>}
        </Card>
      </div>
    </>
  )
}

function FileLeaveModal({ me, year, types, balances, requests, holidays, onClose, onDone }: {
  me: Profile; year: number; types: LeaveType[]; balances: LeaveBalance[]; requests: LeaveRequest[]; holidays: PublicHoliday[]
  onClose: () => void; onDone: () => void
}) {
  const today = todayISO()
  const [form, setForm] = useState({ leave_type_id: types[0]?.id ?? '', start_date: today, end_date: today, half_day: 'none' as HalfDay, reason: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const type = types.find(t => t.id === form.leave_type_id)
  const single = form.start_date === form.end_date
  const days = countLeaveDays(form.start_date, form.end_date, single ? form.half_day : 'none', holidays.map(h => h.date))
  const reqYear = Number(form.start_date.slice(0, 4)) || year
  // Balances are only loaded for the current year; other years are checked on submit.
  const summary = type && reqYear === year ? summarizeBalance(type, balances.find(b => b.leave_type_id === type.id) ?? null, requests, year) : null
  const after = summary?.available != null ? summary.available - days : null
  const invalid = form.end_date < form.start_date

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null)
    try {
      await api('/api/leave/requests', 'POST', { ...form, half_day: single ? form.half_day : 'none' })
      onDone()
    } catch (err) { setError(errorMessage(err)); setBusy(false) }
  }

  return (
    <Modal title="File leave" subtitle={me.name} onClose={onClose}>
      <form onSubmit={submit} className="p-7 flex flex-col gap-4" data-testid="file-leave-form">
        <Field label="Leave type" required>
          <Select value={form.leave_type_id} onChange={e => setForm({ ...form, leave_type_id: e.target.value })} aria-label="Leave type">
            {types.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
          {type && <div className="text-[12px] text-gray-400 mt-1">{type.description}</div>}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From" required><Input type="date" value={form.start_date} aria-label="From"
            onChange={e => setForm({ ...form, start_date: e.target.value, end_date: form.end_date < e.target.value ? e.target.value : form.end_date })} /></Field>
          <Field label="To" required><Input type="date" value={form.end_date} min={form.start_date} aria-label="To" onChange={e => setForm({ ...form, end_date: e.target.value })} /></Field>
        </div>
        {single && (
          <Field label="Duration">
            <Select value={form.half_day} onChange={e => setForm({ ...form, half_day: e.target.value as HalfDay })} aria-label="Duration">
              <option value="none">Full day</option><option value="am">Half day — morning</option><option value="pm">Half day — afternoon</option>
            </Select>
          </Field>
        )}
        <Field label="Reason / notes"><Textarea rows={3} value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} placeholder="Optional — e.g. family holiday, medical appointment" /></Field>

        <div className="rounded-xl bg-[#faf9f8] border border-[#e8e6e3] px-4 py-3 text-[13px]" data-testid="leave-preview">
          {invalid ? <span className="text-red-600 font-semibold">The end date is before the start date.</span>
            : days === 0 ? <span className="text-amber-700 font-semibold">These dates are weekends or public holidays — no leave is needed.</span>
            : <>
                <b>{fmtDays(days)}</b> of {type?.name.toLowerCase()} <span className="text-gray-400">{me.country_code
                  ? `(weekends & public holidays excluded · ${countryName(me.country_code)})`
                  : '(weekends excluded; your country isn’t set, so public holidays aren’t)'}</span>
                {after != null && (
                  <div className="mt-1" style={{ color: after < 0 ? '#b91c1c' : '#15803d' }}>
                    {after < 0 ? `Exceeds your balance by ${fmtDays(-after)}.` : `You’ll have ${fmtDays(after)} left for ${year}.`}
                  </div>
                )}
              </>}
        </div>

        {error && <div className="text-[13px] text-red-600 bg-red-50 rounded-lg px-3 py-2" role="alert">{error}</div>}
        <div className="flex justify-end gap-2.5 pt-1">
          <Btn type="button" variant="secondary" onClick={onClose}>Cancel</Btn>
          <Btn type="submit" disabled={busy || invalid || days === 0 || (after != null && after < 0)}>{busy ? 'Submitting…' : 'Submit request'}</Btn>
        </div>
      </form>
    </Modal>
  )
}

// ── HR: approvals ───────────────────────────────────────────────────────────

function overlaps(a: { start_date: string; end_date: string }, b: { start_date: string; end_date: string }) {
  return a.start_date <= b.end_date && b.start_date <= a.end_date
}

function Approvals({ me, year, balances, requests, employees, typeById, onMsg }: Sub) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const byId = new Map(employees.map(e => [e.id, e]))
  const today = todayISO(), horizon = addDays(today, 14)
  const pending = requests.filter(r => r.status === 'pending').sort((a, b) => a.start_date.localeCompare(b.start_date))
  const away = requests.filter(r => r.status === 'approved' && overlaps(r, { start_date: today, end_date: horizon }))
    .sort((a, b) => a.start_date.localeCompare(b.start_date))

  const decide = async (r: LeaveRequest, action: 'approve' | 'reject') => {
    setBusy(r.id); onMsg(null)
    try {
      await api(`/api/leave/requests/${r.id}/decision`, 'POST', { action, note: action === 'reject' ? note : undefined })
      onMsg({ tone: 'ok', text: `${byId.get(r.user_id)?.name ?? 'Request'} — leave ${action === 'approve' ? 'approved' : 'rejected'}.` })
      setRejecting(null); setNote(''); router.refresh()
    } catch (e) { onMsg({ tone: 'err', text: errorMessage(e) }) } finally { setBusy(null) }
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-4">
      <div className="flex flex-col gap-3">
        {pending.length === 0 && <Card><EmptyState icon="✓" message="No leave waiting for approval" /></Card>}
        {pending.map(r => {
          const person = byId.get(r.user_id)
          const type = typeById.get(r.leave_type_id)
          const rYear = Number(r.start_date.slice(0, 4))
          const summary = type && rYear === year ? summarizeBalance(type, balances.find(b => b.user_id === r.user_id && b.leave_type_id === type.id) ?? null, requests.filter(x => x.user_id === r.user_id), year) : null
          const clash = requests.filter(x => x.id !== r.id && x.user_id !== r.user_id && ['approved', 'pending'].includes(x.status) && overlaps(x, r))
          const own = r.user_id === me.id
          return (
            <Card key={r.id} data-testid="pending-leave">
              <div className="flex items-start gap-3 flex-wrap">
                <Avatar initials={person?.avatar_initials ?? '?'} color="#1a1a1a" />
                <div className="flex-1 min-w-[200px]">
                  <div className="text-[14.5px] font-bold">{person?.name ?? 'Unknown'}</div>
                  <div className="text-[12px] text-gray-400">{[person?.job_title, person?.department, person?.country_code ? countryName(person.country_code) : null].filter(Boolean).join(' · ')}</div>
                </div>
                <div className="text-right">
                  <div className="text-[15px] font-extrabold">{fmtDays(Number(r.days))}</div>
                  <div className="text-[11.5px] text-gray-400">filed {fmtShort(r.created_at)}</div>
                </div>
              </div>
              <div className="flex items-center gap-3 flex-wrap mt-3 text-[13.5px]">
                <TypeTag type={type} /><span className="text-gray-300">|</span><span className="font-semibold">{fmtRange(r.start_date, r.end_date, r.half_day)}</span>
              </div>
              {r.reason && <div className="mt-2 text-[13px] text-gray-600 bg-[#faf9f8] rounded-lg px-3 py-2">“{r.reason}”</div>}
              <div className="mt-3 flex flex-col gap-1 text-[12.5px]">
                {summary && (summary.available == null
                  ? <span className="text-gray-500">Unpaid leave — no balance limit ({fmtDays(summary.used)} taken this year)</span>
                  : <span style={{ color: summary.available < 0 ? '#b91c1c' : '#15803d' }} data-testid="balance-after">
                      Balance after approval: {fmtDays(summary.available)} of {summary.entitled} ({fmtDays(summary.used)} used)
                    </span>)}
                {clash.length > 0 && (
                  <span className="text-amber-700">⚠ Also away: {clash.map(c => `${byId.get(c.user_id)?.name ?? 'someone'} (${c.status})`).join(', ')}</span>
                )}
              </div>
              {own ? (
                <div className="mt-4 text-[12.5px] text-gray-500 italic">This is your own request — another HR approver must review it.</div>
              ) : rejecting === r.id ? (
                <div className="mt-4 flex flex-col gap-2">
                  <Textarea rows={2} autoFocus value={note} onChange={e => setNote(e.target.value)} placeholder="Reason for rejecting (shared with the employee)" aria-label="Rejection reason" />
                  <div className="flex justify-end gap-2">
                    <Btn size="sm" variant="secondary" onClick={() => { setRejecting(null); setNote('') }}>Back</Btn>
                    <Btn size="sm" variant="danger" disabled={!note.trim() || busy === r.id} onClick={() => decide(r, 'reject')}>Confirm rejection</Btn>
                  </div>
                </div>
              ) : (
                <div className="mt-4 flex justify-end gap-2">
                  <Btn size="sm" variant="secondary" disabled={busy === r.id} onClick={() => { setRejecting(r.id); setNote('') }}>Reject</Btn>
                  <Btn size="sm" variant="success" disabled={busy === r.id} onClick={() => decide(r, 'approve')}>Approve</Btn>
                </div>
              )}
            </Card>
          )
        })}
      </div>
      <Card className="self-start">
        <h2 className="text-[15px] font-bold mb-1">Who’s away</h2>
        <div className="text-[12px] text-gray-400 mb-2">Approved leave · next 14 days</div>
        {away.length === 0 ? <div className="text-[13px] text-gray-400 py-2">Everyone’s in.</div> : away.map(r => (
          <div key={r.id} className="py-2 border-b border-[#f0eeed] last:border-0" data-testid="away-row">
            <div className="text-[13px] font-semibold">{byId.get(r.user_id)?.name ?? 'Unknown'}</div>
            <div className="text-[11.5px] text-gray-500 flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full" style={{ background: typeById.get(r.leave_type_id)?.color }} />{fmtRange(r.start_date, r.end_date, r.half_day)}</div>
          </div>
        ))}
      </Card>
    </div>
  )
}

// ── HR: all requests ────────────────────────────────────────────────────────

function csvEscape(v: unknown) { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }

function AllRequests({ types, requests, employees, typeById, onMsg }: Sub) {
  const router = useRouter()
  const [status, setStatus] = useState('all')
  const [typeId, setTypeId] = useState('all')
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const byId = new Map(employees.map(e => [e.id, e]))
  const rows = requests.filter(r => (status === 'all' || r.status === status) && (typeId === 'all' || r.leave_type_id === typeId) &&
    (!search.trim() || (byId.get(r.user_id)?.name ?? '').toLowerCase().includes(search.trim().toLowerCase())))

  const exportCsv = () => {
    const lines = [['Employee', 'Email', 'Leave type', 'Start', 'End', 'Half day', 'Days', 'Status', 'Reason', 'Filed', 'Reviewed by', 'Reviewed at', 'HR note'].join(',')]
    for (const r of rows) lines.push([byId.get(r.user_id)?.name, byId.get(r.user_id)?.email, typeById.get(r.leave_type_id)?.name, r.start_date, r.end_date,
      r.half_day === 'none' ? '' : r.half_day, r.days, r.status, r.reason, r.created_at.slice(0, 10), r.reviewed_by ? byId.get(r.reviewed_by)?.name : '', r.reviewed_at?.slice(0, 10), r.review_note].map(csvEscape).join(','))
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }))
    a.download = `leave-requests-${todayISO()}.csv`; a.click(); URL.revokeObjectURL(a.href)
  }

  const cancel = async (r: LeaveRequest) => {
    if (!confirm(`Cancel ${byId.get(r.user_id)?.name}'s leave on ${fmtRange(r.start_date, r.end_date, r.half_day)}?`)) return
    setBusy(r.id); onMsg(null)
    try { await api(`/api/leave/requests/${r.id}/cancel`, 'POST'); onMsg({ tone: 'ok', text: 'Leave cancelled.' }); router.refresh() }
    catch (e) { onMsg({ tone: 'err', text: errorMessage(e) }) } finally { setBusy(null) }
  }

  return (
    <Card className="!p-0 overflow-hidden">
      <div className="flex items-center gap-2.5 flex-wrap px-5 py-4 border-b border-[#e8e6e3]">
        <h2 className="text-[15px] font-bold mr-auto">All leave requests <span className="text-gray-400 font-semibold">{rows.length}</span></h2>
        <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search employee…" className="!w-44" />
        <select aria-label="Status filter" value={status} onChange={e => setStatus(e.target.value)} className="px-3 py-2 border-[1.5px] border-[#e8e6e3] rounded-lg text-[13px] bg-white">
          <option value="all">All statuses</option>{Object.entries(LEAVE_STATUS_STYLES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <select aria-label="Type filter" value={typeId} onChange={e => setTypeId(e.target.value)} className="px-3 py-2 border-[1.5px] border-[#e8e6e3] rounded-lg text-[13px] bg-white">
          <option value="all">All types</option>{types.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <Btn size="sm" variant="secondary" onClick={exportCsv}>Export CSV</Btn>
      </div>
      {rows.length === 0 ? <EmptyState icon="◷" message="No matching requests" /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead><tr className="text-left text-[11px] uppercase tracking-wide text-gray-400 border-b border-[#e8e6e3]">
              <th className="px-5 py-2.5 font-bold">Employee</th><th className="px-3 py-2.5 font-bold">Type</th><th className="px-3 py-2.5 font-bold">Dates</th>
              <th className="px-3 py-2.5 font-bold">Days</th><th className="px-3 py-2.5 font-bold">Status</th><th className="px-3 py-2.5 font-bold">Reviewed</th><th className="px-5 py-2.5" />
            </tr></thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id} className="border-b border-[#f0eeed] last:border-0" data-testid="all-leave-row">
                  <td className="px-5 py-3"><div className="font-semibold">{byId.get(r.user_id)?.name ?? 'Unknown'}</div><div className="text-[11.5px] text-gray-400">filed {fmtShort(r.created_at)}</div></td>
                  <td className="px-3 py-3"><TypeTag type={typeById.get(r.leave_type_id)} /></td>
                  <td className="px-3 py-3 whitespace-nowrap">{fmtRange(r.start_date, r.end_date, r.half_day)}{r.reason && <div className="text-[11.5px] text-gray-400 max-w-[240px] truncate whitespace-normal">{r.reason}</div>}</td>
                  <td className="px-3 py-3 font-semibold">{Number(r.days)}</td>
                  <td className="px-3 py-3"><StatusPill status={r.status} /></td>
                  <td className="px-3 py-3 text-[12px] text-gray-500 max-w-[220px]">{r.reviewed_by ? <>{byId.get(r.reviewed_by)?.name ?? '—'}{r.review_note ? <div className="text-gray-400">“{r.review_note}”</div> : null}</> : '—'}</td>
                  <td className="px-5 py-3 text-right">
                    {r.status === 'pending' && <Link href="/employee/leave?tab=approvals" className="text-[12.5px] font-semibold mr-3" style={{ color: '#15803d' }}>Review</Link>}
                    {['pending', 'approved'].includes(r.status) && <button disabled={busy === r.id} onClick={() => cancel(r)} className="text-[12.5px] font-semibold cursor-pointer" style={{ color: '#D42020' }}>Cancel</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

// ── HR: credits ─────────────────────────────────────────────────────────────

function Credits({ year, types, balances, requests, employees, onMsg }: Props & { onMsg: Sub['onMsg'] }) {
  const [editing, setEditing] = useState<{ person: Profile; type: LeaveType; balance: LeaveBalance } | null>(null)
  const limited = types.filter(t => t.default_days != null)
  return (
    <Card className="!p-0 overflow-hidden">
      <div className="px-5 py-4 border-b border-[#e8e6e3]">
        <h2 className="text-[15px] font-bold">Leave credits · {year}</h2>
        <p className="text-[12px] text-gray-400 mt-0.5">Available / total entitlement (pro-rata for new starters). Click a balance to adjust it.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead><tr className="text-left text-[11px] uppercase tracking-wide text-gray-400 border-b border-[#e8e6e3]">
            <th className="px-5 py-2.5 font-bold">Employee</th>
            {limited.map(t => <th key={t.id} className="px-3 py-2.5 font-bold"><span className="inline-flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full" style={{ background: t.color }} />{t.name}</span></th>)}
          </tr></thead>
          <tbody>
            {employees.map(p => (
              <tr key={p.id} className="border-b border-[#f0eeed] last:border-0" data-testid="credit-row">
                <td className="px-5 py-3"><div className="font-semibold">{p.name}</div><div className="text-[11.5px] text-gray-400">{p.start_date ? `Started ${fmtShort(p.start_date)}` : ''}</div></td>
                {limited.map(t => {
                  const b = balances.find(x => x.user_id === p.id && x.leave_type_id === t.id)
                  const s = summarizeBalance(t, b ?? null, requests.filter(r => r.user_id === p.id), year)
                  return (
                    <td key={t.id} className="px-3 py-2">
                      {b ? (
                        <button onClick={() => setEditing({ person: p, type: t, balance: b })} className="text-left rounded-lg px-2 py-1 -mx-2 hover:bg-[#faf9f8] cursor-pointer" data-testid="credit-cell">
                          <span className="font-bold" style={{ color: (s.available ?? 0) < 0 ? '#b91c1c' : '#1a1a1a' }}>{s.available}</span>
                          <span className="text-gray-400"> / {s.entitled}</span>
                          {Number(b.adjustment_days) !== 0 && <span className="ml-1 text-[10.5px] font-bold" style={{ color: '#7c3aed' }} title={b.adjustment_note ?? ''}>adj</span>}
                          {s.pending > 0 && <div className="text-[11px] text-amber-600">{fmtDays(s.pending)} pending</div>}
                        </button>
                      ) : <span className="text-gray-300">—</span>}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && <AdjustModal {...editing} requests={requests} year={year} onClose={() => setEditing(null)} onMsg={onMsg} />}
    </Card>
  )
}

function AdjustModal({ person, type, balance, requests, year, onClose, onMsg }: {
  person: Profile; type: LeaveType; balance: LeaveBalance; requests: LeaveRequest[]; year: number; onClose: () => void; onMsg: Sub['onMsg']
}) {
  const router = useRouter()
  const [entitled, setEntitled] = useState(String(balance.entitled_days))
  const [adjustment, setAdjustment] = useState(String(balance.adjustment_days))
  const [note, setNote] = useState(balance.adjustment_note ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const s = summarizeBalance(type, { ...balance, entitled_days: Number(entitled) || 0, adjustment_days: Number(adjustment) || 0 }, requests.filter(r => r.user_id === person.id), year)
  const save = async () => {
    setBusy(true); setError(null)
    try {
      await api(`/api/leave/balances/${balance.id}`, 'PATCH', { entitled_days: entitled, adjustment_days: adjustment, adjustment_note: note })
      onMsg({ tone: 'ok', text: `${person.name}'s ${type.name.toLowerCase()} updated.` }); onClose(); router.refresh()
    } catch (e) { setError(errorMessage(e)); setBusy(false) }
  }
  return (
    <Modal title={`${type.name} · ${year}`} subtitle={person.name} onClose={onClose}>
      <div className="p-7 flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Entitlement (days)"><Input type="number" step="0.5" min="0" value={entitled} onChange={e => setEntitled(e.target.value)} aria-label="Entitlement" /></Field>
          <Field label="Adjustment (+/− days)"><Input type="number" step="0.5" value={adjustment} onChange={e => setAdjustment(e.target.value)} aria-label="Adjustment" /></Field>
        </div>
        <Field label="Adjustment note"><Input value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. 3 days carried over from last year" /></Field>
        <div className="rounded-xl bg-[#faf9f8] border border-[#e8e6e3] px-4 py-3 text-[13px] grid grid-cols-4 gap-2 text-center">
          {[['Total', s.entitled], ['Used', s.used], ['Pending', s.pending], ['Available', s.available ?? 0]].map(([l, v]) => (
            <div key={l as string}><div className="text-[11px] uppercase text-gray-400 font-bold">{l}</div><div className="text-[17px] font-extrabold" style={{ color: l === 'Available' && Number(v) < 0 ? '#b91c1c' : undefined }}>{v}</div></div>
          ))}
        </div>
        {error && <div className="text-[13px] text-red-600 bg-red-50 rounded-lg px-3 py-2" role="alert">{error}</div>}
        <div className="flex justify-end gap-2.5"><Btn variant="secondary" onClick={onClose}>Cancel</Btn><Btn onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save credits'}</Btn></div>
      </div>
    </Modal>
  )
}
