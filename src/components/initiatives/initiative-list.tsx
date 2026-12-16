'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Btn, Input, Textarea } from '@/components/ui/form'
import { errorMessage } from '@/lib/lms/shared'
import { addWeeks, fmtWeek, INITIATIVE_LIMITS as L, isOpen, REPORTABLE_STATUSES, STATUS_META, type InitiativeStatus } from '@/lib/initiatives/shared'
import type { Initiative } from '@/types'

export type Msg = { tone: 'ok' | 'err'; text: string } | null

export async function callApi(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json?.error ?? `Request failed (${res.status})`)
  return json
}

export function StatusBadge({ status, className = '' }: { status: string; className?: string }) {
  const m = STATUS_META[status as InitiativeStatus] ?? STATUS_META.not_started
  return <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${className}`} style={{ background: m.bg, color: m.fg }}
    title={status === 'carried_over' ? 'Not done — moved to the following week' : undefined} data-testid="status-badge">{m.label}</span>
}

export function CarryBadge({ item }: { item: Initiative }) {
  if (!item.carry_count) return null
  return (
    <span className="inline-flex px-1.5 py-px rounded-full text-[10.5px] font-bold whitespace-nowrap" style={{ background: '#fef3c7', color: '#b45309' }}
      title={`First planned for the week of ${fmtWeek(item.origin_week)}`} data-testid="carry-badge">
      Carried over{item.carry_count > 1 ? ` ×${item.carry_count}` : ''}
    </span>
  )
}

// One week's initiatives. `editable`: the viewer owns them and the week can
// still change (this week or next week).
export function InitiativeList({ items, week, currentWeek, editable, onMsg, emptyText = 'Nothing planned.' }: {
  items: Initiative[]; week: string; currentWeek: string; editable: boolean; onMsg: (m: Msg) => void; emptyText?: string
}) {
  if (!items.length) return <div className="text-[13px] text-gray-400 py-3" data-testid="initiative-empty">{emptyText}</div>
  return (
    <div className="flex flex-col">
      {items.map(i => <InitiativeRow key={i.id} item={i} week={week} currentWeek={currentWeek} editable={editable} onMsg={onMsg} />)}
    </div>
  )
}

function InitiativeRow({ item, week, currentWeek, editable, onMsg }: {
  item: Initiative; week: string; currentWeek: string; editable: boolean; onMsg: (m: Msg) => void
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(item.title)
  const [description, setDescription] = useState(item.description)
  // Optimistic status: shown until the refreshed initiative arrives (or the save fails).
  const [pending, setPending] = useState<{ from: string; to: string } | null>(null)
  const status = (pending && pending.from === item.status ? pending.to : item.status) as InitiativeStatus
  const canChange = editable && item.status !== 'carried_over'
  const closed = status === 'done' || status === 'dropped'
  const nextWeek = addWeeks(currentWeek, 1)

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true); onMsg(null)
    try { await fn(); if (ok) onMsg({ tone: 'ok', text: ok }); setEditing(false); router.refresh() }
    catch (e) { setPending(null); onMsg({ tone: 'err', text: errorMessage(e) }) }
    finally { setBusy(false) }
  }
  const patch = (body: Record<string, unknown>, ok?: string) => run(() => callApi(`/api/initiatives/${item.id}`, 'PATCH', body), ok)
  const setStatus = (to: string) => { setPending({ from: item.status, to }); patch({ status: to }) }

  if (editing) {
    return (
      <form className="flex flex-col gap-2 py-2.5 border-b border-[#f5f4f2]" data-testid="initiative-edit"
        onSubmit={e => { e.preventDefault(); patch({ title, description }, 'Initiative updated.') }}>
        <Input autoFocus value={title} maxLength={L.titleMax} onChange={e => setTitle(e.target.value)} className="!py-1.5" aria-label="Initiative" />
        <Textarea rows={3} value={description} maxLength={L.descriptionMax} onChange={e => setDescription(e.target.value)} aria-label="Details" placeholder="Details or action plan (optional)" />
        <div className="flex justify-end gap-2">
          <button type="button" className="text-[12px] font-semibold text-gray-500 cursor-pointer" onClick={() => { setEditing(false); setTitle(item.title); setDescription(item.description) }}>Cancel</button>
          <Btn size="sm" type="submit" disabled={busy || !title.trim()}>Save</Btn>
        </div>
      </form>
    )
  }

  return (
    <div className="group relative flex items-start gap-3 py-2.5 border-b border-[#f5f4f2] last:border-0 flex-wrap md:flex-nowrap" data-testid="initiative-row" data-status={item.status}>
      <div className="w-[104px] flex-shrink-0 pt-px">
        {canChange && status !== 'dropped' ? (
          <select value={status} disabled={busy} onChange={e => setStatus(e.target.value)} aria-label={`Status of “${item.title}”`}
            className="w-full px-1.5 py-[3px] rounded-full text-[11px] font-bold border-0 cursor-pointer outline-none"
            style={{ background: STATUS_META[status].bg, color: STATUS_META[status].fg }}>
            {REPORTABLE_STATUSES.map(s => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
          </select>
        ) : <StatusBadge status={item.status} />}
      </div>
      <div className="flex-1 min-w-0">
        <div className={`text-[13.5px] font-semibold ${closed ? 'text-gray-400 line-through' : 'text-gray-800'}`} data-testid="initiative-title">{item.title}</div>
        {item.description && <div className="text-[12.5px] text-gray-500 whitespace-pre-line mt-0.5" data-testid="initiative-description">{item.description}</div>}
        {item.carry_count > 0 && <div className="mt-1"><CarryBadge item={item} /></div>}
      </div>
      {canChange && (
        // Phones: a line of actions under the initiative. Desktop: shown over the row's right edge on hover / focus.
        <div className="flex items-center gap-2.5 text-[11.5px] font-semibold w-full pl-[116px] md:w-auto md:pl-3 md:absolute md:right-0 md:top-2 md:py-1 md:bg-white md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100 transition-opacity" data-testid="initiative-actions">
          {status !== 'dropped' && <button className="text-gray-500 hover:text-gray-800 cursor-pointer" disabled={busy} onClick={() => setEditing(true)}>Edit</button>}
          {isOpen(status) && week === currentWeek && <button className="text-gray-500 hover:text-gray-800 cursor-pointer" disabled={busy} onClick={() => patch({ week_start: nextWeek }, 'Moved to next week.')}>Next week →</button>}
          {isOpen(status) && week === nextWeek && <button className="text-gray-500 hover:text-gray-800 cursor-pointer" disabled={busy} onClick={() => patch({ week_start: currentWeek }, 'Moved to this week.')}>← This week</button>}
          {isOpen(status) && <button className="text-gray-500 hover:text-gray-800 cursor-pointer" disabled={busy} onClick={() => patch({ status: 'dropped' }, 'Initiative dropped.')}>Drop</button>}
          {status === 'dropped' && <button className="text-gray-500 hover:text-gray-800 cursor-pointer" disabled={busy} onClick={() => patch({ status: 'not_started' }, 'Initiative restored.')}>Restore</button>}
          {item.carry_count === 0 && <button className="cursor-pointer" style={{ color: '#D42020' }} disabled={busy}
            onClick={() => confirm(`Delete “${item.title}”?`) && run(() => callApi(`/api/initiatives/${item.id}`, 'DELETE'), 'Initiative deleted.')}>Delete</button>}
        </div>
      )}
    </div>
  )
}

// Add an initiative to a week (title, optional details).
export function AddInitiative({ week, onMsg, label = 'Add an initiative…' }: { week: string; onMsg: (m: Msg) => void; label?: string }) {
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [details, setDetails] = useState(false)
  const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    setBusy(true); onMsg(null)
    try {
      await callApi('/api/initiatives', 'POST', { title, description, week_start: week })
      setTitle(''); setDescription(''); setDetails(false); router.refresh()
    } catch (err) { onMsg({ tone: 'err', text: errorMessage(err) }) }
    finally { setBusy(false) }
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-2 mt-3 pt-3 border-t border-[#f0eeed]" data-testid={`add-initiative-${week}`}>
      <div className="flex items-center gap-2">
        <Input value={title} maxLength={L.titleMax} onChange={e => setTitle(e.target.value)} placeholder={label} aria-label="New initiative" className="!py-1.5 flex-1 min-w-0" />
        {!details && <button type="button" className="text-[12px] font-semibold text-gray-500 hover:text-gray-800 cursor-pointer whitespace-nowrap" onClick={() => setDetails(true)}>+ Details</button>}
        <Btn size="sm" type="submit" disabled={busy || !title.trim()}>Add</Btn>
      </div>
      {details && <Textarea rows={3} value={description} maxLength={L.descriptionMax} onChange={e => setDescription(e.target.value)}
        placeholder="Details or action plan (optional)" aria-label="New initiative details" />}
    </form>
  )
}
