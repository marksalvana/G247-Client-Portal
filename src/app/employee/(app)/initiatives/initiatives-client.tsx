'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card, StatCard } from '@/components/ui/card'
import { Btn, Select, Textarea } from '@/components/ui/form'
import { Avatar } from '@/components/ui/avatar'
import { AddInitiative, callApi, CarryBadge, InitiativeList, type Msg } from '@/components/initiatives/initiative-list'
import { errorMessage, fmtShort } from '@/lib/lms/shared'
import { addWeeks, fmtWeek, INITIATIVE_LIMITS as L, isEditableWeek, isOpen, relativeWeek, REVIEWS_PATH, ROLLOVER_LABEL, type InitiativeStatus } from '@/lib/initiatives/shared'
import type { Person } from '@/lib/initiatives/shared'
import type { Initiative, InitiativeFeedback, Profile } from '@/types'

type Props = {
  me: Profile; owner: Person
  mode: 'mine' | 'review'          // My Initiatives, or Review Initiatives viewing as a colleague
  access: { isOwner: boolean; isSubscriber: boolean }
  week: string; currentWeek: string   // always this week (past weeks: see the completed log)
  initiatives: Initiative[]; feedback: InitiativeFeedback[]
  completed: Initiative[]; completedSince: string   // log: done in the last month
  subscribers?: Person[]; directory?: Person[]; manager?: Person | null   // mine only
  colleagues?: Person[]            // review only: everyone who subscribed me ("View as")
}


function Notice({ msg }: { msg: Msg }) {
  if (!msg) return null
  return <div className="mb-4 text-[13px] rounded-lg px-3 py-2" role="status" style={msg.tone === 'ok' ? { background: '#f0fdf4', color: '#15803d' } : { background: '#fef2f2', color: '#b91c1c' }}>{msg.text}</div>
}

export function InitiativesClient(props: Props) {
  const { owner, mode, week, subscribers = [], colleagues = [] } = props
  const router = useRouter()
  const [msg, setMsg] = useState<Msg>(null)
  const [busy, setBusy] = useState(false)
  const mine = mode === 'mine'
  const stopReviewing = async () => {
    if (!confirm(`Stop reviewing ${owner.name}’s initiatives? You won’t see them any more unless ${owner.name.split(' ')[0]} subscribes you again.`)) return
    setBusy(true)
    try { await callApi('/api/initiatives/subscribers', 'DELETE', { owner_id: owner.id }); router.push(REVIEWS_PATH) }
    catch (e) { setMsg({ tone: 'err', text: errorMessage(e) }); setBusy(false) }
  }

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <div className="flex items-end justify-between gap-3 flex-wrap mb-5 mt-1">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>Planning</div>
          {mine ? (
            <>
              <h1 className="text-xl md:text-2xl font-extrabold">My Initiatives</h1>
              <p className="text-[13px] text-gray-400 mt-1">
                List what you’ll complete this week and your targets for next week, and keep each initiative’s status up to date for the weekly meeting.
                Anything not done moves to next week automatically on {ROLLOVER_LABEL}.
              </p>
            </>
          ) : (
            <>
              <h1 className="text-xl md:text-2xl font-extrabold">Review Initiatives</h1>
              <p className="text-[13px] text-gray-400 mt-1">See a colleague’s week the way they see it: this week’s initiatives, next week’s targets and what they completed. Leave feedback for the weekly meeting.</p>
            </>
          )}
        </div>
      </div>

      {!mine && (
        <Card className="mb-5 !py-4" data-testid="view-as">
          <div className="flex items-center gap-3 flex-wrap">
            <label htmlFor="view-as" className="text-[13px] font-bold">View as</label>
            <Avatar initials={owner.avatar_initials} size="sm" color="#1a1a1a" />
            <Select id="view-as" value={owner.id} aria-label="View as" className="!w-72 font-semibold"
              onChange={e => router.push(`${REVIEWS_PATH}?as=${e.target.value}`)}>
              {colleagues.map(c => <option key={c.id} value={c.id}>{c.name}{c.job_title ? ` — ${c.job_title}` : ''}</option>)}
            </Select>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold" style={{ background: '#f3f4f6', color: '#4b5563' }} data-testid="readonly-badge">View only</span>
            <span className="sr-only" data-testid="viewing-name">{owner.name}</span>
            <span className="flex-1" />
            <Btn variant="secondary" size="sm" disabled={busy} onClick={stopReviewing} data-testid="stop-reviewing">Stop reviewing {owner.name.split(' ')[0]}</Btn>
          </div>
          <p className="text-[12px] text-gray-400 mt-2">{colleagues.length} colleague{colleagues.length === 1 ? ' has' : 's have'} subscribed you to their initiatives.</p>
        </Card>
      )}

      {mine && <Subscribers subscribers={subscribers} directory={props.directory ?? []} manager={props.manager ?? null} onMsg={setMsg} />}

      <Notice msg={msg} />

      <WeekView key={`${owner.id}:${week}`} {...props} onMsg={setMsg} />
    </div>
  )
}

// ── Subscribers (My Initiatives) ────────────────────────────────────────────

// The colleagues who can see your plan under Review Initiatives.
function Subscribers({ subscribers, directory, manager, onMsg }: { subscribers: Person[]; directory: Person[]; manager: Person | null; onMsg: (m: Msg) => void }) {
  const router = useRouter()
  const [adding, setAdding] = useState(false)
  const [pick, setPick] = useState('')
  const [busy, setBusy] = useState(false)
  const subscribed = new Set(subscribers.map(s => s.id))
  const choices = directory.filter(p => !subscribed.has(p.id))
  const suggestManager = manager && !subscribed.has(manager.id) && manager.employee_status !== 'inactive' ? manager : null
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true); onMsg(null)
    try { await fn(); onMsg({ tone: 'ok', text: ok }); setAdding(false); setPick(''); router.refresh() }
    catch (e) { onMsg({ tone: 'err', text: errorMessage(e) }) } finally { setBusy(false) }
  }
  const add = (p: Person) => run(() => callApi('/api/initiatives/subscribers', 'POST', { subscriber_id: p.id }), `${p.name} is now subscribed to your initiatives.`)
  const remove = (p: Person) => confirm(`Remove ${p.name}? They’ll no longer see your initiatives.`) &&
    run(() => callApi('/api/initiatives/subscribers', 'DELETE', { subscriber_id: p.id }), `${p.name} was removed from your subscribers.`)

  return (
    <Card className="mb-5 !py-4" data-testid="subscribers">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[13px] font-bold mr-1">Subscribers</span>
        {subscribers.map(p => (
          <span key={p.id} className="inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-full border border-[#e8e6e3] bg-[#faf9f8] text-[12.5px]" data-testid="subscriber-chip">
            <Avatar initials={p.avatar_initials} size="sm" color={p.employee_status === 'inactive' ? '#c4c4c4' : '#1a1a1a'} />
            <span className="font-semibold">{p.name}</span>
            {manager?.id === p.id && <span className="text-gray-400">manager</span>}
            <button className="text-gray-400 hover:text-red-600 cursor-pointer ml-0.5" disabled={busy} onClick={() => remove(p)} aria-label={`Remove ${p.name}`}>✕</button>
          </span>
        ))}
        {adding ? (
          <form className="flex items-center gap-2" onSubmit={e => { e.preventDefault(); const p = choices.find(c => c.id === pick); if (p) add(p) }}>
            <Select autoFocus value={pick} onChange={e => setPick(e.target.value)} className="!w-60 !py-1.5" aria-label="Colleague to subscribe">
              <option value="">Choose a colleague…</option>
              {choices.map(p => <option key={p.id} value={p.id}>{p.name}{p.job_title ? ` — ${p.job_title}` : ''}</option>)}
            </Select>
            <Btn size="sm" type="submit" disabled={busy || !pick}>Add</Btn>
            <button type="button" className="text-[12px] font-semibold text-gray-500 cursor-pointer" onClick={() => { setAdding(false); setPick('') }}>Cancel</button>
          </form>
        ) : (
          <button className="text-[12.5px] font-semibold cursor-pointer px-2.5 py-1 rounded-full border border-dashed border-gray-300 text-gray-600 hover:border-gray-400"
            onClick={() => setAdding(true)} data-testid="add-subscriber">+ Add subscriber</button>
        )}
        {suggestManager && !adding && (
          <button className="text-[12.5px] font-semibold cursor-pointer" style={{ color: '#D42020' }} disabled={busy} onClick={() => add(suggestManager)} data-testid="add-manager">
            + Add {suggestManager.name} (your manager)
          </button>
        )}
      </div>
      <p className="text-[12px] mt-2" style={{ color: subscribers.length ? '#9ca3af' : '#b45309' }}>
        {subscribers.length
          ? 'Subscribers see your initiatives, their statuses and what you completed under Review Initiatives, and can leave feedback. Add the people you report to.'
          : 'No one can see your initiatives yet. Add the people you report to, so they can review your plan before the weekly meeting.'}
      </p>
    </Card>
  )
}

// ── Weekly plan ─────────────────────────────────────────────────────────────

function WeekView({ me, owner, access, week, currentWeek, initiatives, feedback, completed, completedSince, onMsg }: Props & { onMsg: (m: Msg) => void }) {
  const next = addWeeks(week, 1)
  const thisWeek = initiatives.filter(i => i.week_start === week)
  const nextWeek = initiatives.filter(i => i.week_start === next)
  const counted = thisWeek.filter(i => i.status !== 'dropped')
  const done = counted.filter(i => i.status === 'done').length
  const open = counted.filter(i => isOpen(i.status)).length
  const blocked = counted.filter(i => i.status === 'blocked')
  const carriedIn = counted.filter(i => i.carry_count > 0).length
  const editThis = access.isOwner && isEditableWeek(week, currentWeek)
  const editNext = access.isOwner && isEditableWeek(next, currentWeek)
  const weekTitle = (w: string) => relativeWeek(w, currentWeek)

  return (
    <>
      <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
        <div data-testid="week-label-box">
          <div className="text-[14px] font-bold" data-testid="week-label">This week</div>
          <div className="text-[12px] text-gray-400">{fmtWeek(week)}</div>
        </div>
        <CopySummary owner={owner} week={week} thisWeek={thisWeek} nextWeek={nextWeek} onMsg={onMsg} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4 mb-5">
        <StatCard label={`Done · ${weekTitle(week).toLowerCase()}`} value={`${done}/${counted.length}`} sub={counted.length ? `${Math.round(done / counted.length * 100)}% of initiatives` : 'nothing planned'} color="#22a861" icon="✓" />
        <StatCard label="Still open" value={open} sub={carriedIn ? `${carriedIn} carried over from earlier` : `move to next week on ${ROLLOVER_LABEL}`} color="#2563eb" icon="○" />
        <StatCard label="Blocked" value={blocked.length} sub={blocked.length ? blocked.map(i => i.title).join(', ') : 'nothing blocked'} color="#D42020" icon="!" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-4">
        <Card data-testid="week-this">
          <h2 className="text-[15px] font-bold">{access.isOwner ? 'This week: what I’m completing' : 'This week'}</h2>
          <p className="text-[12px] text-gray-400 mt-0.5 mb-2">{fmtWeek(week)} · anything not done moves to next week on {ROLLOVER_LABEL}</p>
          <InitiativeList items={thisWeek} week={week} currentWeek={currentWeek} editable={editThis} onMsg={onMsg}
            emptyText={access.isOwner ? 'No initiatives yet. Add what you’ll complete this week.' : 'No initiatives this week yet.'} />
          {editThis && <AddInitiative week={week} onMsg={onMsg} label="Add an initiative for this week…" />}
        </Card>
        <Card data-testid="week-next">
          <h2 className="text-[15px] font-bold">{weekTitle(next)}: {next > currentWeek ? 'targets' : 'the plan'}</h2>
          <p className="text-[12px] text-gray-400 mt-0.5 mb-2">{fmtWeek(next)}{next > currentWeek ? (access.isOwner ? ' · what I aim to complete' : ' · what they aim to complete') : ''}</p>
          <InitiativeList items={nextWeek} week={next} currentWeek={currentWeek} editable={editNext} onMsg={onMsg}
            emptyText={next <= currentWeek ? 'Nothing planned.' : access.isOwner ? 'No targets yet. Add what you aim to complete next week.' : 'No targets yet.'} />
          {editNext && <AddInitiative week={next} onMsg={onMsg} label={`Add a target for ${weekTitle(next).toLowerCase()}…`} />}
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <CompletedLog items={completed} since={completedSince} currentWeek={currentWeek} />
        <FeedbackCard owner={owner} access={access} week={week} feedback={feedback.filter(f => f.week_start === week)} me={me.id} onMsg={onMsg} />
      </div>
    </>
  )
}

// Log of the initiatives completed in the last month, newest week first.
function CompletedLog({ items, since, currentWeek }: { items: Initiative[]; since: string; currentWeek: string }) {
  const weeks = [...new Set(items.map(i => i.week_start))].sort().reverse()
  const doneOn = (i: Initiative) => new Date(i.done_at!).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' })
  return (
    <Card className="!p-0 overflow-hidden self-start" data-testid="completed-log">
      <div className="px-5 pt-5 pb-3 border-b border-[#f0eeed]">
        <h2 className="text-[15px] font-bold">Completed in the last month</h2>
        <p className="text-[12px] text-gray-400 mt-0.5">Since {fmtShort(since)} · {items.length} initiative{items.length === 1 ? '' : 's'} done</p>
      </div>
      {items.length === 0 ? <div className="px-5 py-4 text-[13px] text-gray-400" data-testid="completed-empty">Nothing completed in the last month.</div> : (
        <div className="max-h-[560px] overflow-y-auto px-5 pb-4">
          {weeks.map(w => {
            const rows = items.filter(i => i.week_start === w)
            return (
              <div key={w} data-testid="completed-week">
                <div className="sticky top-0 bg-white pt-3 pb-1 text-[11.5px] font-bold uppercase tracking-wide text-gray-500">
                  {relativeWeek(w, currentWeek)} <span className="font-semibold normal-case tracking-normal text-gray-400">· {fmtWeek(w)} · {rows.length} done</span>
                </div>
                {rows.map(i => (
                  <div key={i.id} className="flex items-start gap-2.5 py-2 border-b border-[#f5f4f2] last:border-0" data-testid="completed-item">
                    <span className="mt-[1px] w-[18px] h-[18px] rounded-full flex items-center justify-center text-[11px] font-bold flex-shrink-0" style={{ background: '#dcfce7', color: '#15803d' }} aria-hidden>✓</span>
                    <div className="flex-1 min-w-0">
                      <div className="text-[13.5px] font-semibold text-gray-800">{i.title}</div>
                      {i.description && <div className="text-[12px] text-gray-500 whitespace-pre-line line-clamp-2">{i.description}</div>}
                      {i.carry_count > 0 && <div className="mt-1"><CarryBadge item={i} /></div>}
                    </div>
                    <span className="text-[11.5px] text-gray-400 whitespace-nowrap pt-0.5" data-testid="completed-date">{doneOn(i)}</span>
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}

// Subscribers' feedback on a week; a subscriber edits their own.
function FeedbackCard({ owner, access, week, feedback, me, onMsg }: {
  owner: Person; access: Props['access']; week: string; feedback: InitiativeFeedback[]; me: string; onMsg: (m: Msg) => void
}) {
  const router = useRouter()
  const myFeedback = feedback.find(f => f.reviewer_id === me) ?? null
  const others = feedback.filter(f => f !== myFeedback)
  const [draft, setDraft] = useState(myFeedback?.comment ?? '')
  const [busy, setBusy] = useState(false)
  const first = owner.name.split(' ')[0]
  const save = async () => {
    setBusy(true); onMsg(null)
    try {
      await callApi('/api/initiatives/feedback', 'PUT', { owner_id: owner.id, week_start: week, comment: draft })
      onMsg({ tone: 'ok', text: draft.trim() ? 'Feedback saved.' : 'Feedback removed.' }); router.refresh()
    } catch (e) { onMsg({ tone: 'err', text: errorMessage(e) }) } finally { setBusy(false) }
  }
  return (
    <Card className="self-start" data-testid="week-feedback">
      <h2 className="text-[15px] font-bold">Feedback</h2>
      <p className="text-[12px] text-gray-400 mt-0.5 mb-3">{access.isSubscriber ? `From ${first}’s subscribers · shown to ${first}` : 'From your subscribers'} · {fmtWeek(week)}</p>
      {others.length === 0 && !access.isSubscriber && <div className="text-[13px] text-gray-400" data-testid="feedback-empty">No feedback for this week yet.</div>}
      {others.map(f => (
        <div key={f.id} className="mb-3 pb-3 border-b border-[#f0eeed] last:border-0 last:mb-0 last:pb-0" data-testid="feedback-item">
          <div className="text-[13.5px] whitespace-pre-wrap text-gray-700">{f.comment}</div>
          <div className="text-[11.5px] text-gray-400 mt-1">— {f.reviewer_name}, {fmtShort(f.updated_at)}</div>
        </div>
      ))}
      {access.isSubscriber && (
        <div className={others.length ? 'mt-3 pt-3 border-t border-[#f0eeed]' : ''}>
          <Textarea rows={3} maxLength={L.feedbackMax} value={draft} onChange={e => setDraft(e.target.value)} aria-label="Your feedback"
            placeholder="Agreed priorities, decisions and help you'll give." />
          <div className="flex items-center justify-between mt-2 gap-2">
            <span className="text-[11.5px] text-gray-400">{myFeedback ? `Your feedback · saved ${fmtShort(myFeedback.updated_at)}` : ''}</span>
            <Btn size="sm" disabled={busy || draft.trim() === (myFeedback?.comment ?? '')} onClick={save}>Save feedback</Btn>
          </div>
        </div>
      )}
    </Card>
  )
}

// Plain-text weekly update to paste into chat or email before the meeting.
function CopySummary({ owner, week, thisWeek, nextWeek, onMsg }: {
  owner: Person; week: string; thisWeek: Initiative[]; nextWeek: Initiative[]; onMsg: (m: Msg) => void
}) {
  const build = () => {
    const line = (i: Initiative, mark: string) => `  ${mark} ${i.title}${i.carry_count ? ` (carried over${i.carry_count > 1 ? ` ×${i.carry_count}` : ''})` : ''}`
    const section = (title: string, items: Initiative[], mark: string) => [`${title} (${items.length}):`, ...(items.length ? items.map(i => line(i, mark)) : ['  —']), '']
    const by = (...s: InitiativeStatus[]) => thisWeek.filter(i => s.includes(i.status))
    return [
      `Weekly update — ${owner.name} — ${fmtWeek(week)}`, '',
      ...section('Done', by('done'), '✓'),
      ...section('In progress', by('in_progress'), '•'),
      ...section('Blocked', by('blocked'), '!'),
      ...section('Not started', by('not_started'), '○'),
      ...section(`Targets for ${fmtWeek(addWeeks(week, 1))}`, nextWeek.filter(i => i.status !== 'dropped'), '•'),
    ].join('\n').trim()
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(build()); onMsg({ tone: 'ok', text: 'Weekly update copied — paste it into chat or email.' }) }
    catch { onMsg({ tone: 'err', text: 'Couldn’t copy to the clipboard.' }) }
  }
  return <Btn size="sm" variant="secondary" onClick={copy} data-testid="copy-summary">Copy weekly update</Btn>
}
