'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Btn, Textarea } from '@/components/ui/form'
import { errorMessage, fmtShort } from '@/lib/lms/shared'
import { CONCERN_LIMITS as L, categoryLabel, concernRef, isOpenConcern } from '@/lib/concerns/shared'
import type { ConcernUpdate, EmployeeConcern } from '@/types'
import { ConcernStatusPill, UrgentTag, When } from '../concern-ui'

type Msg = { tone: 'ok' | 'err'; text: string } | null
type Props = {
  meId: string; viewer: 'reporter' | 'handler'
  concern: EmployeeConcern; updates: ConcernUpdate[]
  staffNames: Record<string, string>; subjectStatus: string | null; submitted: boolean
}

async function api(url: string, body: unknown) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json?.error ?? `Request failed (${res.status})`)
  return json
}

export function ConcernDetailClient({ meId, viewer, concern: c, updates, staffNames, subjectStatus, submitted }: Props) {
  const [msg, setMsg] = useState<Msg>(submitted
    ? { tone: 'ok', text: `Your report ${concernRef(c.ref_no)} was sent to HR. You’ll see HR’s updates and any questions on this page.` }
    : null)
  const isHandler = viewer === 'handler'
  const open = isOpenConcern(c)

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <Link href={isHandler ? '/employee/concerns' : '/employee/concerns?tab=my'} className="text-[12.5px] font-semibold no-underline" style={{ color: '#D42020' }}>
        ← {isHandler ? 'Employee Concerns' : 'My reports'}
      </Link>
      <div className="flex items-end justify-between gap-3 flex-wrap mt-2 mb-5">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }} data-testid="concern-ref">{concernRef(c.ref_no)}</div>
          <h1 className="text-xl md:text-2xl font-extrabold flex items-center gap-2 flex-wrap">
            {categoryLabel(c.category)} <ConcernStatusPill status={c.status} />{c.urgent && <UrgentTag />}
          </h1>
          <p className="text-[13px] text-gray-400 mt-1">
            {isHandler ? <>Reported by <b className="text-gray-600">{c.reporter_name}</b>{!c.reporter_id && ' (account deleted)'} · </> : null}
            Submitted <When iso={c.created_at} />
          </p>
        </div>
      </div>

      {msg && <div className="mb-4 text-[13px] rounded-lg px-3 py-2" role="status" style={msg.tone === 'ok' ? { background: '#f0fdf4', color: '#15803d' } : { background: '#fef2f2', color: '#b91c1c' }}>{msg.text}</div>}

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-4">
        <div className="flex flex-col gap-4 min-w-0">
          {c.status === 'resolved' && c.resolution && (
            <Card className="!border-[#bbf7d0]" data-testid="concern-outcome">
              <div className="text-[11px] font-bold uppercase tracking-[1px] mb-1.5" style={{ color: '#15803d' }}>Outcome</div>
              <p className="text-[13.5px] whitespace-pre-wrap">{c.resolution}</p>
              {c.resolved_at && <div className="text-[11.5px] text-gray-400 mt-2">Resolved <When iso={c.resolved_at} dateOnly />{isHandler && c.resolved_by ? ` by ${staffNames[c.resolved_by] ?? 'HR'}` : ''}</div>}
            </Card>
          )}
          <ReportDetails c={c} isHandler={isHandler} subjectStatus={subjectStatus} />
          <Timeline meId={meId} viewer={viewer} c={c} updates={updates} staffNames={staffNames} onMsg={setMsg} />
        </div>
        <div className="flex flex-col gap-4">
          {isHandler ? <CaseActions meId={meId} c={c} staffNames={staffNames} onMsg={setMsg} />
            : <ReporterStatus c={c} open={open} onMsg={setMsg} />}
        </div>
      </div>
    </div>
  )
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="py-2.5 border-b border-[#f0eeed] last:border-0 grid grid-cols-1 sm:grid-cols-[170px_1fr] gap-1 text-[13.5px]">
      <div className="text-[11.5px] font-bold uppercase tracking-[0.8px] text-gray-400 pt-0.5">{label}</div>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

function ReportDetails({ c, isHandler, subjectStatus }: { c: EmployeeConcern; isHandler: boolean; subjectStatus: string | null }) {
  return (
    <Card data-testid="concern-details">
      <h2 className="text-[15px] font-bold mb-1">Report</h2>
      <Detail label="Category">{categoryLabel(c.category)}</Detail>
      <Detail label="About">
        {c.subject_name ? (
          <span>
            {c.subject_name}
            {isHandler && c.subject_user_id && (
              <Link href={`/employee/hr/employees/${c.subject_user_id}`} className="ml-2 text-[12px] font-semibold" style={{ color: '#D42020' }}>Employee record →</Link>
            )}
            {isHandler && subjectStatus === 'inactive' && <span className="ml-2 text-[11px] text-gray-400">(deactivated)</span>}
            {!c.subject_user_id && <span className="ml-2 text-[11px] text-gray-400">(not on the staff list)</span>}
          </span>
        ) : <span className="text-gray-400">No one in particular</span>}
      </Detail>
      <Detail label="When it happened">{c.incident_date ? fmtShort(c.incident_date) : <span className="text-gray-400">Not given</span>}</Detail>
      <Detail label="What happened"><p className="whitespace-pre-wrap break-words" data-testid="concern-description">{c.description}</p></Detail>
      <Detail label="Witnesses / evidence">{c.witnesses ? <p className="whitespace-pre-wrap break-words">{c.witnesses}</p> : <span className="text-gray-400">None given</span>}</Detail>
    </Card>
  )
}

// ── Timeline + composer ─────────────────────────────────────────────────────

function statusLabel(u: ConcernUpdate, previous: ConcernUpdate[]) {
  switch (u.status) {
    case 'new': return 'Report submitted'
    case 'in_review': return previous.some(p => p.kind === 'status' && p.status === 'resolved') ? 'Reopened' : 'HR started reviewing'
    case 'resolved': return 'Resolved'
    case 'withdrawn': return 'Withdrawn'
    default: return 'Updated'
  }
}

function Timeline({ meId, viewer, c, updates, staffNames, onMsg }: {
  meId: string; viewer: 'reporter' | 'handler'; c: EmployeeConcern; updates: ConcernUpdate[]; staffNames: Record<string, string>; onMsg: (m: Msg) => void
}) {
  const router = useRouter()
  const isHandler = viewer === 'handler'
  const [text, setText] = useState('')
  const [internal, setInternal] = useState(isHandler && !c.reporter_id)
  const [busy, setBusy] = useState(false)
  const canWrite = isHandler || isOpenConcern(c)
  const canMessageReporter = !!c.reporter_id

  const author = (u: ConcernUpdate) => {
    if (u.author_role === 'reporter') return u.author_id === meId ? 'You' : c.reporter_name
    if (!isHandler) return 'HR team'
    return u.author_id === meId ? 'You' : (u.author_id && staffNames[u.author_id]) || 'HR'
  }

  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); onMsg(null)
    try {
      await api(`/api/concerns/${c.id}/messages`, { body: text, internal })
      setText('')
      onMsg({ tone: 'ok', text: internal ? 'Internal note added.' : isHandler ? 'Message sent to the reporter.' : 'Added to your report — HR can see it now.' })
      router.refresh()
    } catch (err) { onMsg({ tone: 'err', text: errorMessage(err) }) } finally { setBusy(false) }
  }

  return (
    <Card className="!p-0 overflow-hidden">
      <div className="px-5 py-4 border-b border-[#e8e6e3]">
        <h2 className="text-[15px] font-bold">Updates</h2>
        <p className="text-[12px] text-gray-400 mt-0.5">{isHandler ? 'Messages are shown to the reporter. Internal notes are visible to HR only.' : 'Messages between you and HR about this report.'}</p>
      </div>
      <ol className="px-5 py-2">
        {updates.map((u, i) => (
          <li key={u.id} className="py-3 border-b border-[#f0eeed] last:border-0" data-testid="concern-update">
            {u.kind === 'status' ? (
              <div className="text-[13px]">
                <span className="font-semibold">{statusLabel(u, updates.slice(0, i))}</span>
                <span className="text-gray-400"> · {author(u)} · <When iso={u.created_at} /></span>
                {u.body && <p className="mt-1.5 text-[13.5px] whitespace-pre-wrap break-words text-gray-700">{u.body}</p>}
              </div>
            ) : (
              <div className={u.internal ? 'rounded-lg px-3 py-2.5 -mx-1' : ''} style={u.internal ? { background: '#f5f3ff' } : undefined}>
                <div className="text-[12px] text-gray-400">
                  <b className="text-gray-700">{author(u)}</b>
                  {u.internal && <span className="ml-1.5 text-[10.5px] font-bold px-1.5 py-px rounded-full" style={{ background: '#ede9fe', color: '#6d28d9' }}>Internal note</span>}
                  <span> · <When iso={u.created_at} /></span>
                </div>
                <p className="mt-1 text-[13.5px] whitespace-pre-wrap break-words">{u.body}</p>
              </div>
            )}
          </li>
        ))}
      </ol>
      {canWrite ? (
        <form onSubmit={send} className="px-5 py-4 border-t border-[#e8e6e3] bg-[#faf9f8] flex flex-col gap-2.5" data-testid="concern-composer">
          {isHandler && (
            <div className="flex gap-4 text-[13px]" role="radiogroup" aria-label="Message type">
              <label className={`flex items-center gap-1.5 ${canMessageReporter ? 'cursor-pointer' : 'opacity-50'}`}>
                <input type="radio" name="kind" checked={!internal} disabled={!canMessageReporter} onChange={() => setInternal(false)} /> Message to reporter
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="radio" name="kind" checked={internal} onChange={() => setInternal(true)} /> Internal note (HR only)
              </label>
            </div>
          )}
          <Textarea rows={3} value={text} maxLength={L.textMax} onChange={e => setText(e.target.value)} aria-label="Message"
            placeholder={isHandler ? (internal ? 'Notes for the HR team — not shown to the reporter' : 'Ask a question or give an update — the reporter will see this') : 'Add more information or answer HR’s questions'} />
          <div className="flex justify-end">
            <Btn type="submit" size="sm" disabled={busy || !text.trim()}>{busy ? 'Sending…' : internal ? 'Add note' : isHandler ? 'Send message' : 'Add to report'}</Btn>
          </div>
        </form>
      ) : (
        <div className="px-5 py-3.5 border-t border-[#e8e6e3] bg-[#faf9f8] text-[12.5px] text-gray-500">
          This report is {c.status === 'resolved' ? 'resolved' : 'withdrawn'}. If you need to raise something else, <Link href="/employee/concerns?tab=my" className="font-semibold" style={{ color: '#D42020' }}>submit a new report</Link>.
        </div>
      )}
    </Card>
  )
}

// ── Side panels ─────────────────────────────────────────────────────────────

function ReporterStatus({ c, open, onMsg }: { c: EmployeeConcern; open: boolean; onMsg: (m: Msg) => void }) {
  const router = useRouter()
  const [withdrawing, setWithdrawing] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const explain: Record<string, string> = {
    new: 'HR has received your report and will pick it up shortly.',
    in_review: 'HR is looking into your report. They may message you here.',
    resolved: 'HR has closed this report. The outcome is shown on the left.',
    withdrawn: 'You withdrew this report. HR keeps a record of it.',
  }
  const withdraw = async () => {
    setBusy(true); onMsg(null)
    try {
      await api(`/api/concerns/${c.id}/status`, { action: 'withdraw', message: reason })
      onMsg({ tone: 'ok', text: 'Report withdrawn.' }); setWithdrawing(false); router.refresh()
    } catch (err) { onMsg({ tone: 'err', text: errorMessage(err) }) } finally { setBusy(false) }
  }
  return (
    <Card className="self-start" data-testid="reporter-status">
      <h2 className="text-[15px] font-bold mb-2">Status</h2>
      <div className="mb-2"><ConcernStatusPill status={c.status} /></div>
      <p className="text-[13px] text-gray-600">{explain[c.status]}</p>
      {open && (withdrawing ? (
        <div className="mt-4 flex flex-col gap-2">
          <Textarea rows={2} value={reason} maxLength={L.textMax} onChange={e => setReason(e.target.value)} aria-label="Reason for withdrawing" placeholder="Optional — why you’re withdrawing it" />
          <div className="flex justify-end gap-2">
            <Btn size="sm" variant="secondary" onClick={() => setWithdrawing(false)}>Back</Btn>
            <Btn size="sm" variant="danger" disabled={busy} onClick={withdraw}>Confirm withdrawal</Btn>
          </div>
        </div>
      ) : (
        <Btn size="sm" variant="secondary" className="mt-4" onClick={() => setWithdrawing(true)}>Withdraw report</Btn>
      ))}
      <div className="mt-4 rounded-lg px-3 py-2.5 text-[12px]" style={{ background: '#fef2f2', color: '#991b1b' }}>
        If anyone is in immediate danger, call <b>000</b>.
      </div>
    </Card>
  )
}

function CaseActions({ meId, c, staffNames, onMsg }: { meId: string; c: EmployeeConcern; staffNames: Record<string, string>; onMsg: (m: Msg) => void }) {
  const router = useRouter()
  const [mode, setMode] = useState<'resolve' | 'reopen' | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const open = isOpenConcern(c)
  const mine = c.assigned_to === meId

  const act = async (action: 'take' | 'resolve' | 'reopen', message = '') => {
    setBusy(true); onMsg(null)
    try {
      await api(`/api/concerns/${c.id}/status`, { action, message })
      onMsg({ tone: 'ok', text: action === 'take' ? 'You’re now handling this concern.' : action === 'resolve' ? 'Concern resolved — the outcome was shared with the reporter.' : 'Concern reopened.' })
      setMode(null); setText(''); router.refresh()
    } catch (err) { onMsg({ tone: 'err', text: errorMessage(err) }) } finally { setBusy(false) }
  }

  return (
    <Card className="self-start" data-testid="case-actions">
      <h2 className="text-[15px] font-bold mb-3">Case</h2>
      <div className="text-[13px] flex flex-col gap-2 mb-4">
        <div className="flex justify-between gap-3"><span className="text-gray-400">Status</span><ConcernStatusPill status={c.status} /></div>
        <div className="flex justify-between gap-3"><span className="text-gray-400">Assigned to</span>
          <span className="font-semibold" data-testid="concern-assignee">{c.assigned_to ? (mine ? 'You' : staffNames[c.assigned_to] ?? 'HR') : 'Unassigned'}</span></div>
        <div className="flex justify-between gap-3"><span className="text-gray-400">Last updated</span><span><When iso={c.updated_at} dateOnly /></span></div>
      </div>

      {mode ? (
        <div className="flex flex-col gap-2">
          <label className="text-[11.5px] font-bold text-gray-500 uppercase tracking-[0.8px]" htmlFor="case-text">
            {mode === 'resolve' ? 'Outcome for the reporter *' : 'Note to the reporter (optional)'}
          </label>
          <Textarea id="case-text" rows={4} value={text} maxLength={mode === 'resolve' ? L.resolutionMax : L.textMax} onChange={e => setText(e.target.value)}
            placeholder={mode === 'resolve' ? 'What HR did and the outcome, as you’d like the reporter to read it. Keep confidential details about others out.' : 'Why the concern is being reopened'} />
          <div className="flex justify-end gap-2">
            <Btn size="sm" variant="secondary" onClick={() => { setMode(null); setText('') }}>Back</Btn>
            <Btn size="sm" variant={mode === 'resolve' ? 'success' : 'primary'} disabled={busy || (mode === 'resolve' && !text.trim())} onClick={() => act(mode, text)}>
              {mode === 'resolve' ? 'Resolve concern' : 'Reopen'}
            </Btn>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {open && !(mine && c.status === 'in_review') && (
            <Btn size="sm" disabled={busy} onClick={() => act('take')}>{c.assigned_to ? 'Take over this case' : 'Take this case'}</Btn>
          )}
          {open && <Btn size="sm" variant="success" disabled={busy} onClick={() => setMode('resolve')}>Resolve…</Btn>}
          {c.status === 'resolved' && <Btn size="sm" variant="secondary" disabled={busy} onClick={() => setMode('reopen')}>Reopen</Btn>}
          {c.status === 'withdrawn' && <p className="text-[12.5px] text-gray-500">The reporter withdrew this concern. You can still add internal notes.</p>}
        </div>
      )}
      <p className="text-[11.5px] text-gray-400 mt-4">Treat this report as confidential. Don’t share who reported it with the person concerned.</p>
    </Card>
  )
}
