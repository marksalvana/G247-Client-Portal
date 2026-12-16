'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Btn, EmptyState, Field, Input, Textarea } from '@/components/ui/form'
import { Modal } from '@/components/ui/modal'
import { When } from '@/components/ui/when'
import { AnnouncementCard } from '@/components/announcements/announcement-card'
import { errorMessage } from '@/lib/lms/shared'
import { ANNOUNCEMENT_LIMITS as L, ANNOUNCEMENT_STATE_STYLES, announcementState, byDashboardOrder, plainText, type AnnouncementState } from '@/lib/announcements/shared'
import type { Announcement } from '@/types'

type Msg = { tone: 'ok' | 'err'; text: string } | null

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json?.error ?? `Request failed (${res.status})`)
  return json
}

// <input type="datetime-local"> works in the browser's local time.
const toLocalInput = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16) }
const fromLocalInput = (v: string) => new Date(v).toISOString()

const GROUPS: { state: AnnouncementState; title: string; sub: string; empty: string }[] = [
  { state: 'active',    title: 'Active',    sub: 'Shown first on everyone’s Employee Portal dashboard, important ones on top.', empty: 'No active announcements — the section is hidden on dashboards.' },
  { state: 'scheduled', title: 'Scheduled', sub: 'Will appear automatically at their start time.', empty: 'Nothing scheduled.' },
  { state: 'ended',     title: 'Ended',     sub: 'No longer shown to employees.', empty: 'No past announcements.' },
]

export function AnnouncementsClient({ announcements, now }: { announcements: Announcement[]; now: number }) {
  const router = useRouter()
  const [editing, setEditing] = useState<Announcement | 'new' | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<Msg>(null)
  // Active ones in dashboard order (what employees see); the rest newest first.
  const grouped = (s: AnnouncementState) => {
    const rows = announcements.filter(a => announcementState(a, now) === s)
    return s === 'active' ? [...rows].sort(byDashboardOrder) : rows
  }

  const act = async (a: Announcement, kind: 'end' | 'delete') => {
    if (kind === 'delete' && !confirm(`Delete “${a.title}”? This can’t be undone.`)) return
    if (kind === 'end' && !confirm(`End “${a.title}” now? It will disappear from dashboards.`)) return
    setBusy(a.id); setMsg(null)
    try {
      await call(`/api/hr/announcements/${a.id}`, kind === 'end' ? 'PATCH' : 'DELETE', kind === 'end' ? { action: 'end' } : undefined)
      setMsg({ tone: 'ok', text: kind === 'end' ? 'Announcement ended — it’s no longer shown on dashboards.' : 'Announcement deleted.' })
      router.refresh()
    } catch (e) { setMsg({ tone: 'err', text: errorMessage(e) }) } finally { setBusy(null) }
  }

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <div className="flex items-end justify-between gap-3 flex-wrap mb-6">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>HR Management</div>
          <h1 className="text-xl md:text-2xl font-extrabold">Announcements</h1>
          <p className="text-[13px] text-gray-400 mt-1">Post company-wide announcements. Active announcements are the first thing everyone sees on their dashboard.</p>
        </div>
        <Btn onClick={() => setEditing('new')} data-testid="announcement-new">+ New announcement</Btn>
      </div>

      {msg && <div className="mb-4 text-[13px] rounded-lg px-3 py-2" role="status" style={msg.tone === 'ok' ? { background: '#f0fdf4', color: '#15803d' } : { background: '#fef2f2', color: '#b91c1c' }}>{msg.text}</div>}

      <div className="flex flex-col gap-5">
        {GROUPS.map(g => {
          const rows = grouped(g.state)
          return (
            <Card key={g.state} className="!p-0 overflow-hidden" data-testid={`announcements-${g.state}`}>
              <div className="px-5 py-4 border-b border-[#e8e6e3]">
                <h2 className="text-[15px] font-bold">{g.title} <span className="text-gray-400 font-semibold">{rows.length}</span></h2>
                <p className="text-[12px] text-gray-400 mt-0.5">{g.sub}</p>
              </div>
              {rows.length === 0 ? <EmptyState icon="◈" message={g.empty} /> : rows.map(a => (
                <div key={a.id} className="px-5 py-4 border-b border-[#f0eeed] last:border-0 flex gap-4 items-start flex-wrap md:flex-nowrap" data-testid="announcement-row">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-[14.5px] break-words">{a.title}</span>
                      <StatePill state={g.state} />
                      {a.important && <span className="text-[10.5px] font-bold px-1.5 py-px rounded-full" style={{ background: '#fee2e2', color: '#b91c1c' }}>Important</span>}
                    </div>
                    <div className="text-[13px] text-gray-600 mt-1 line-clamp-2 break-words">{plainText(a.body)}</div>
                    <div className="text-[11.5px] text-gray-400 mt-1.5">
                      By {a.author_name} · {g.state === 'scheduled' ? 'Starts' : 'Started'} <When iso={a.starts_at} /> · {a.ends_at ? <>{g.state === 'ended' ? 'Ended' : 'Ends'} <When iso={a.ends_at} /></> : 'Until ended by HR'}
                    </div>
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    <Btn size="sm" variant="secondary" disabled={busy === a.id} onClick={() => setEditing(a)}>Edit</Btn>
                    {g.state === 'active' && <Btn size="sm" variant="secondary" disabled={busy === a.id} onClick={() => act(a, 'end')}>End now</Btn>}
                    <Btn size="sm" variant="danger" disabled={busy === a.id} onClick={() => act(a, 'delete')}>Delete</Btn>
                  </div>
                </div>
              ))}
            </Card>
          )
        })}
      </div>

      {editing && (
        <AnnouncementModal
          existing={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={text => { setEditing(null); setMsg({ tone: 'ok', text }); router.refresh() }}
        />
      )}
    </div>
  )
}

function StatePill({ state }: { state: AnnouncementState }) {
  const s = ANNOUNCEMENT_STATE_STYLES[state]
  return <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold" style={{ background: s.bg, color: s.fg }}>{s.label}</span>
}

function AnnouncementModal({ existing, onClose, onSaved }: { existing: Announcement | null; onClose: () => void; onSaved: (msg: string) => void }) {
  const [form, setForm] = useState(() => ({
    title: existing?.title ?? '',
    body: existing?.body ?? '',
    important: existing?.important ?? false,
    startNow: true,                 // new: post now · edit: keep the current start
    starts_at: existing ? toLocalInput(existing.starts_at) : '',
    hasEnd: !!existing?.ends_at,
    ends_at: existing?.ends_at ? toLocalInput(existing.ends_at) : '',
  }))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const valid = !!form.title.trim() && !!form.body.trim() && (form.startNow || !!form.starts_at) && (!form.hasEnd || !!form.ends_at)

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null)
    try {
      const payload = {
        title: form.title, body: form.body, important: form.important,
        ...(form.startNow ? {} : { starts_at: fromLocalInput(form.starts_at) }),   // omitted = now (new) / unchanged (edit)
        ends_at: form.hasEnd ? fromLocalInput(form.ends_at) : null,
      }
      const { announcement } = existing
        ? await call(`/api/hr/announcements/${existing.id}`, 'PATCH', payload)
        : await call('/api/hr/announcements', 'POST', payload)
      const state = announcementState(announcement as Announcement)
      onSaved(state === 'active' ? (existing ? 'Announcement updated.' : 'Announcement posted — it’s now the first thing on everyone’s dashboard.')
        : state === 'scheduled' ? 'Announcement scheduled — it will appear on dashboards at its start time.'
        : 'Announcement saved. It has ended, so it isn’t shown on dashboards.')
    } catch (err) { setError(errorMessage(err)); setBusy(false) }
  }

  const radio = 'flex items-center gap-2 text-[13px] cursor-pointer'
  return (
    <Modal title={existing ? 'Edit announcement' : 'New announcement'} subtitle="Company-wide · Employee Portal" onClose={onClose} width={680}>
      <form onSubmit={save} className="p-7 flex flex-col gap-4" data-testid="announcement-form">
        <Field label="Title" required>
          <Input value={form.title} maxLength={L.titleMax} onChange={e => setForm({ ...form, title: e.target.value })} aria-label="Title" placeholder="e.g. Office closed for the holidays" />
        </Field>
        <Field label="Message" required>
          <Textarea rows={6} value={form.body} maxLength={L.bodyMax} onChange={e => setForm({ ...form, body: e.target.value })} aria-label="Message"
            placeholder={'What everyone needs to know. Formatting: **bold**, *italic*, - bullet lists, [link text](https://…)'} />
          <div className="text-[11.5px] text-gray-400 mt-1 flex justify-between"><span>Supports **bold**, *italic*, bullet lists and links.</span><span>{form.body.length}/{L.bodyMax}</span></div>
        </Field>
        <label className="flex items-start gap-2.5 text-[13px] cursor-pointer rounded-xl border border-[#e8e6e3] px-4 py-3">
          <input type="checkbox" className="mt-0.5" checked={form.important} onChange={e => setForm({ ...form, important: e.target.checked })} aria-label="Important" />
          <span><b>Mark as important.</b> <span className="text-gray-500">Highlighted in red and listed above other announcements.</span></span>
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <fieldset className="flex flex-col gap-2">
            <legend className="text-[11.5px] font-bold text-gray-500 uppercase tracking-[0.8px] mb-1">Show from</legend>
            <label className={radio}><input type="radio" name="start" checked={form.startNow} onChange={() => setForm({ ...form, startNow: true })} />
              {existing ? 'Keep the current start' : 'Now'}</label>
            <label className={radio}><input type="radio" name="start" checked={!form.startNow} onChange={() => setForm({ ...form, startNow: false, starts_at: form.starts_at || toLocalInput(new Date().toISOString()) })} aria-label="Schedule start" />
              {existing ? 'Change the start' : 'Schedule for later'}</label>
            {!form.startNow && <Input type="datetime-local" value={form.starts_at} onChange={e => setForm({ ...form, starts_at: e.target.value })} aria-label="Start date and time" />}
          </fieldset>
          <fieldset className="flex flex-col gap-2">
            <legend className="text-[11.5px] font-bold text-gray-500 uppercase tracking-[0.8px] mb-1">Show until</legend>
            <label className={radio}><input type="radio" name="end" checked={!form.hasEnd} onChange={() => setForm({ ...form, hasEnd: false })} />I end it</label>
            <label className={radio}><input type="radio" name="end" checked={form.hasEnd} onChange={() => setForm({ ...form, hasEnd: true })} aria-label="Set an end date" />A date and time</label>
            {form.hasEnd && <Input type="datetime-local" value={form.ends_at} onChange={e => setForm({ ...form, ends_at: e.target.value })} aria-label="End date and time" />}
          </fieldset>
        </div>

        {(form.title.trim() || form.body.trim()) && (
          <div>
            <div className="text-[11.5px] font-bold text-gray-500 uppercase tracking-[0.8px] mb-1.5">Preview on the dashboard</div>
            <div className="rounded-xl p-3" style={{ background: '#f2f1ef' }} data-testid="announcement-preview">
              <AnnouncementCard a={{ title: form.title.trim() || 'Untitled', body: form.body.trim() || ' ', important: form.important, author_name: existing?.author_name ?? 'You', starts_at: existing?.starts_at ?? new Date().toISOString() }} />
            </div>
          </div>
        )}

        {error && <div className="text-[13px] text-red-600 bg-red-50 rounded-lg px-3 py-2" role="alert">{error}</div>}
        <div className="flex justify-end gap-2.5 pt-1">
          <Btn type="button" variant="secondary" onClick={onClose}>Cancel</Btn>
          <Btn type="submit" disabled={busy || !valid}>{busy ? 'Saving…' : existing ? 'Save changes' : form.startNow ? 'Post announcement' : 'Schedule announcement'}</Btn>
        </div>
      </form>
    </Modal>
  )
}

