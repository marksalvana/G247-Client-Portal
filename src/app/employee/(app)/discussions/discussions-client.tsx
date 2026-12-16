'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Btn, EmptyState, Field, Input, Select, Textarea } from '@/components/ui/form'
import { Modal } from '@/components/ui/modal'
import { Markdown } from '@/components/lms/markdown'
import { VoteWidget } from '@/components/discussions/vote-widget'
import { AuthorLine, CategoryPill, Tag } from '@/components/discussions/bits'
import { errorMessage } from '@/lib/lms/shared'
import { plainText } from '@/lib/announcements/shared'
import { DISCUSSION_CATEGORIES, DISCUSSION_LIMITS as L, DISCUSSION_SORTS, type DiscussionSort } from '@/lib/discussions/shared'
import type { DiscussionAuthor, DiscussionCategory, DiscussionTopic } from '@/types'

type Props = {
  meId: string; topics: DiscussionTopic[]; hasMore: boolean; limit: number
  authors: Record<string, DiscussionAuthor>; myVotes: Record<string, number>
  sort: DiscussionSort; category: string | null; q: string
}

export function DiscussionsClient({ meId, topics, hasMore, limit, authors, myVotes, sort, category, q }: Props) {
  const router = useRouter()
  const [showNew, setShowNew] = useState(false)
  const [search, setSearch] = useState(q)
  const href = (over: Partial<{ sort: string; category: string | null; q: string; limit: number }>) => {
    const p = new URLSearchParams()
    const next = { sort, category, q, ...over }
    if (next.sort !== 'active') p.set('sort', next.sort)
    if (next.category) p.set('category', next.category)
    if (next.q) p.set('q', next.q)
    if (over.limit) p.set('limit', String(over.limit))
    const s = p.toString()
    return `/employee/discussions${s ? `?${s}` : ''}`
  }
  const pill = 'px-2.5 py-0.5 rounded-full text-[11px] font-semibold border no-underline whitespace-nowrap'
  const chip = (active: boolean) => active
    ? { background: '#D42020', color: 'white', borderColor: '#D42020' }
    : { background: 'white', color: '#374151', borderColor: '#e8e6e3' }

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <div className="flex items-end justify-between gap-3 flex-wrap mb-5">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>Community</div>
          <h1 className="text-xl md:text-2xl font-extrabold">Discussion Board</h1>
          <p className="text-[13px] text-gray-400 mt-1">Ask questions, share ideas and chat with the whole company. Vote up what’s useful.</p>
        </div>
        <Btn onClick={() => setShowNew(true)} data-testid="topic-new">+ New topic</Btn>
      </div>

      {/* One toolbar row: category pills, then sort and search. */}
      <div className="flex items-center gap-x-3 gap-y-2.5 flex-wrap mb-5" data-testid="board-toolbar">
        <div className="flex gap-1.5 flex-wrap items-center">
          <Link href={href({ category: null })} className={pill} style={chip(!category)} data-testid="category-all">All topics</Link>
          {DISCUSSION_CATEGORIES.map(c => (
            <Link key={c.id} href={href({ category: c.id })} data-testid={`category-${c.id}`} className={pill} style={chip(category === c.id)}>{c.label}</Link>
          ))}
        </div>
        {/* Sort sits right after the pills; the search wraps first on narrower screens. */}
        <label className="ml-auto flex items-center gap-1.5 text-[12px] font-semibold text-gray-500">
          Sort by
          <select aria-label="Sort topics" data-testid="topic-sort" value={sort} onChange={e => router.push(href({ sort: e.target.value }))}
            className="px-2.5 py-1.5 border-[1.5px] border-[#e8e6e3] rounded-lg text-[12.5px] font-semibold text-gray-700 bg-white cursor-pointer">
            {DISCUSSION_SORTS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        <form className="flex gap-2 w-full sm:w-auto" onSubmit={e => { e.preventDefault(); router.push(href({ q: search.trim() })) }}>
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search topics…" className="!w-full sm:!w-52 !py-1.5 !text-[12.5px]" aria-label="Search topics" />
          {q && <Btn type="button" size="sm" variant="secondary" onClick={() => { setSearch(''); router.push(href({ q: '' })) }}>Clear</Btn>}
        </form>
      </div>

      <Card className="!p-0 overflow-hidden">
        {topics.length === 0 ? (
          <EmptyState icon="✉" message={q || category ? 'No topics match' : 'No topics yet'} sub={q || category ? 'Try another search or category.' : 'Start the first conversation with “New topic”.'} />
        ) : topics.map(t => (
          <div key={t.id} className="flex gap-3 px-4 md:px-5 py-4 border-b border-[#f0eeed] last:border-0 hover:bg-[#faf9f8]" data-testid="topic-row">
            <VoteWidget kind="topic" id={t.id} score={t.score} myVote={(myVotes[t.id] ?? 0) as -1 | 0 | 1} own={t.author_id === meId} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap mb-0.5">
                {t.pinned && <Tag tone="pin">📌 Pinned</Tag>}
                {t.locked && <Tag tone="lock">🔒 Locked</Tag>}
                <CategoryPill category={t.category} />
              </div>
              <Link href={`/employee/discussions/${t.id}`} className="block text-[15px] font-bold leading-snug no-underline text-inherit hover:text-[#D42020] break-words" data-testid="topic-title">{t.title}</Link>
              <p className="text-[13px] text-gray-500 mt-0.5 line-clamp-2 break-words">{plainText(t.body)}</p>
              <div className="flex items-center gap-3 mt-1.5 flex-wrap">
                <AuthorLine author={t.author_id ? authors[t.author_id] : undefined} at={t.created_at} you={t.author_id === meId} small />
                <Link href={`/employee/discussions/${t.id}#comments`} className="text-[12px] font-semibold text-gray-500 no-underline hover:text-[#D42020]" data-testid="comment-count">
                  💬 {t.comment_count} {t.comment_count === 1 ? 'comment' : 'comments'}
                </Link>
              </div>
            </div>
          </div>
        ))}
      </Card>
      {hasMore && (
        <div className="text-center mt-4">
          <Link href={href({ limit: limit + 50 })} className="text-[13px] font-semibold" style={{ color: '#D42020' }} data-testid="load-more">Show more topics</Link>
        </div>
      )}

      {showNew && <NewTopicModal defaultCategory={(category ?? 'general') as DiscussionCategory} onClose={() => setShowNew(false)} />}
    </div>
  )
}

export function TopicForm({ initial, submitLabel, busyLabel, onSubmit, onCancel }: {
  initial: { title: string; body: string; category: DiscussionCategory }
  submitLabel: string; busyLabel: string
  onSubmit: (v: { title: string; body: string; category: DiscussionCategory }) => Promise<void>; onCancel: () => void
}) {
  const [form, setForm] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const valid = form.title.trim().length >= L.titleMin && !!form.body.trim()
  return (
    <form className="flex flex-col gap-4" data-testid="topic-form" onSubmit={async e => {
      e.preventDefault(); setBusy(true); setError(null)
      try { await onSubmit(form) } catch (err) { setError(errorMessage(err)); setBusy(false) }
    }}>
      <Field label="Title" required>
        <Input value={form.title} maxLength={L.titleMax} onChange={e => setForm({ ...form, title: e.target.value })} aria-label="Title" placeholder="What do you want to talk about?" />
      </Field>
      <Field label="Category" required>
        <Select value={form.category} onChange={e => setForm({ ...form, category: e.target.value as DiscussionCategory })} aria-label="Category">
          {DISCUSSION_CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
        </Select>
      </Field>
      <Field label="Post" required>
        <Textarea rows={7} value={form.body} maxLength={L.bodyMax} onChange={e => setForm({ ...form, body: e.target.value })} aria-label="Post"
          placeholder="Add details. Formatting: **bold**, *italic*, - lists, [links](https://…)" />
        <div className="text-[11.5px] text-gray-400 mt-1 flex justify-between"><span>Everyone in the company can read this.</span><span>{form.body.length}/{L.bodyMax}</span></div>
      </Field>
      {form.body.trim() && (
        <div>
          <div className="text-[11.5px] font-bold text-gray-500 uppercase tracking-[0.8px] mb-1.5">Preview</div>
          <div className="rounded-xl border border-[#e8e6e3] px-4 py-3 text-[13.5px] leading-relaxed flex flex-col gap-2 break-words" data-testid="topic-preview"><Markdown source={form.body} /></div>
        </div>
      )}
      {error && <div className="text-[13px] text-red-600 bg-red-50 rounded-lg px-3 py-2" role="alert">{error}</div>}
      <div className="flex justify-end gap-2.5">
        <Btn type="button" variant="secondary" onClick={onCancel}>Cancel</Btn>
        <Btn type="submit" disabled={busy || !valid}>{busy ? busyLabel : submitLabel}</Btn>
      </div>
    </form>
  )
}

function NewTopicModal({ defaultCategory, onClose }: { defaultCategory: DiscussionCategory; onClose: () => void }) {
  const router = useRouter()
  return (
    <Modal title="New topic" subtitle="Discussion Board · company-wide" onClose={onClose} width={640}>
      <div className="p-7">
        <TopicForm initial={{ title: '', body: '', category: defaultCategory }} submitLabel="Post topic" busyLabel="Posting…" onCancel={onClose}
          onSubmit={async v => {
            const res = await fetch('/api/discussions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v) })
            const json = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(json?.error ?? `Request failed (${res.status})`)
            router.push(`/employee/discussions/${json.topic.id}`)
          }} />
      </div>
    </Modal>
  )
}
