'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Btn, Textarea } from '@/components/ui/form'
import { Markdown } from '@/components/lms/markdown'
import { VoteWidget } from '@/components/discussions/vote-widget'
import { AuthorLine, CategoryPill, Tag } from '@/components/discussions/bits'
import { errorMessage } from '@/lib/lms/shared'
import { DISCUSSION_LIMITS as L } from '@/lib/discussions/shared'
import { TopicForm } from '../discussions-client'
import type { DiscussionAuthor, DiscussionComment, DiscussionTopic } from '@/types'

type Msg = { tone: 'ok' | 'err'; text: string } | null
type Props = {
  meId: string; isHr: boolean; topic: DiscussionTopic; comments: DiscussionComment[]
  authors: Record<string, DiscussionAuthor>; myTopicVote: -1 | 0 | 1; myCommentVotes: Record<string, number>
}

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json?.error ?? `Request failed (${res.status})`)
  return json
}

type CommentSort = 'top' | 'oldest' | 'newest'
// Siblings (comments on the topic, or replies to the same comment) are
// ordered by number of upvotes; equal counts — including none — fall back to
// date, oldest first. Downvotes don't move a comment down the list.
const byUpvotes = (a: DiscussionComment, b: DiscussionComment) => b.upvotes - a.upvotes || a.created_at.localeCompare(b.created_at)
const sorters: Record<CommentSort, (a: DiscussionComment, b: DiscussionComment) => number> = {
  top: byUpvotes,
  oldest: (a, b) => a.created_at.localeCompare(b.created_at),
  newest: (a, b) => b.created_at.localeCompare(a.created_at),
}

export function TopicClient({ meId, isHr, topic: t, comments, authors, myTopicVote, myCommentVotes }: Props) {
  const router = useRouter()
  const [msg, setMsg] = useState<Msg>(null)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [sort, setSort] = useState<CommentSort>('top')
  const isAuthor = t.author_id === meId
  const canComment = !t.locked || isHr

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true); setMsg(null)
    try { await fn(); setMsg({ tone: 'ok', text: ok }); router.refresh() }
    catch (e) { setMsg({ tone: 'err', text: errorMessage(e) }) } finally { setBusy(false) }
  }
  const removeTopic = async () => {
    if (!confirm(isAuthor ? 'Delete your topic and all its comments?' : 'Remove this topic and all its comments? (moderation)')) return
    setBusy(true)
    try { await call(`/api/discussions/${t.id}`, 'DELETE'); router.push('/employee/discussions') }
    catch (e) { setMsg({ tone: 'err', text: errorMessage(e) }); setBusy(false) }
  }

  const topLevel = comments.filter(c => !c.parent_id).sort(sorters[sort])
  const replies = (id: string) => comments.filter(c => c.parent_id === id).sort(byUpvotes)

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <Link href="/employee/discussions" className="text-[12.5px] font-semibold no-underline" style={{ color: '#D42020' }}>← Discussion Board</Link>

      {msg && <div className="mt-3 text-[13px] rounded-lg px-3 py-2" role="status" style={msg.tone === 'ok' ? { background: '#f0fdf4', color: '#15803d' } : { background: '#fef2f2', color: '#b91c1c' }}>{msg.text}</div>}

      <Card className="mt-3" data-testid="topic">
        {editing ? (
          <TopicForm initial={{ title: t.title, body: t.body, category: t.category }} submitLabel="Save changes" busyLabel="Saving…" onCancel={() => setEditing(false)}
            onSubmit={async v => { await call(`/api/discussions/${t.id}`, 'PATCH', v); setEditing(false); setMsg({ tone: 'ok', text: 'Topic updated.' }); router.refresh() }} />
        ) : (
          <div className="flex gap-3 md:gap-4">
            <VoteWidget kind="topic" id={t.id} score={t.score} myVote={myTopicVote} own={isAuthor} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                {t.pinned && <Tag tone="pin">📌 Pinned</Tag>}
                {t.locked && <Tag tone="lock">🔒 Locked</Tag>}
                <CategoryPill category={t.category} />
              </div>
              <h1 className="text-xl md:text-2xl font-extrabold leading-snug break-words" data-testid="topic-heading">{t.title}</h1>
              <div className="mt-1.5"><AuthorLine author={t.author_id ? authors[t.author_id] : undefined} at={t.created_at} edited={t.edited_at} you={isAuthor} /></div>
              <div className="mt-4 text-[14px] leading-relaxed text-gray-800 flex flex-col gap-2.5 break-words" data-testid="topic-body"><Markdown source={t.body} /></div>
              {(isAuthor || isHr) && <div className="flex gap-2 flex-wrap mt-5 pt-4 border-t border-[#f0eeed]" data-testid="topic-actions">
                {isAuthor && <Btn size="sm" variant="secondary" disabled={busy} onClick={() => setEditing(true)}>Edit</Btn>}
                {isAuthor && <Btn size="sm" variant="danger" disabled={busy} onClick={removeTopic}>Delete</Btn>}
                {isHr && <>
                  <Btn size="sm" variant="secondary" disabled={busy} onClick={() => run(() => call(`/api/discussions/${t.id}`, 'PATCH', { pinned: !t.pinned }), t.pinned ? 'Topic unpinned.' : 'Topic pinned to the top of the board.')}>{t.pinned ? 'Unpin' : 'Pin'}</Btn>
                  <Btn size="sm" variant="secondary" disabled={busy} onClick={() => run(() => call(`/api/discussions/${t.id}`, 'PATCH', { locked: !t.locked }), t.locked ? 'Topic unlocked.' : 'Topic locked — no new comments.')}>{t.locked ? 'Unlock' : 'Lock'}</Btn>
                  {!isAuthor && <Btn size="sm" variant="danger" disabled={busy} onClick={removeTopic}>Remove topic</Btn>}
                </>}
              </div>}
            </div>
          </div>
        )}
      </Card>

      <div id="comments" className="mt-6 flex items-center justify-between gap-3 mb-3">
        <h2 className="text-[13px] font-bold uppercase tracking-[1px] text-gray-500">{t.comment_count} {t.comment_count === 1 ? 'comment' : 'comments'}</h2>
        {topLevel.length > 1 && (
          <select aria-label="Sort comments" value={sort} onChange={e => setSort(e.target.value as CommentSort)} className="px-3 py-1.5 border-[1.5px] border-[#e8e6e3] rounded-lg text-[12.5px] bg-white">
            <option value="top">Most upvoted</option><option value="oldest">Oldest</option><option value="newest">Newest</option>
          </select>
        )}
      </div>

      {canComment ? (
        <Card className="mb-4">
          {t.locked && <p className="text-[12px] text-amber-700 mb-2">This topic is locked. As HR you can still comment.</p>}
          <CommentComposer topicId={t.id} placeholder="Add a comment…" submitLabel="Comment" onDone={() => router.refresh()} />
        </Card>
      ) : (
        <div className="mb-4 rounded-xl px-4 py-3 text-[13px] border" style={{ background: '#f9fafb', borderColor: '#e8e6e3', color: '#4b5563' }} data-testid="locked-notice">
          🔒 This topic is locked — new comments are turned off.
        </div>
      )}

      <div className="flex flex-col gap-3" data-testid="comments">
        {topLevel.length === 0 && <div className="text-[13px] text-gray-400 px-1">No comments yet — start the conversation.</div>}
        {topLevel.map(c => (
          <Card key={c.id} className="!p-4">
            <CommentItem c={c} meId={meId} isHr={isHr} canReply={canComment} author={c.author_id ? authors[c.author_id] : undefined} myVote={myCommentVotes[c.id] ?? 0} onMsg={setMsg} />
            {replies(c.id).length > 0 && (
              <div className="mt-3 ml-4 md:ml-10 pl-4 border-l-2 border-[#f0eeed] flex flex-col gap-3" data-testid="replies">
                {replies(c.id).map(r => (
                  <CommentItem key={r.id} c={r} meId={meId} isHr={isHr} canReply={canComment} author={r.author_id ? authors[r.author_id] : undefined} myVote={myCommentVotes[r.id] ?? 0} onMsg={setMsg} />
                ))}
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  )
}

function CommentComposer({ topicId, parentId, placeholder, submitLabel, onDone, onCancel, autoFocus }: {
  topicId: string; parentId?: string; placeholder: string; submitLabel: string; onDone: () => void; onCancel?: () => void; autoFocus?: boolean
}) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <form className="flex flex-col gap-2" data-testid={parentId ? 'reply-composer' : 'comment-composer'} onSubmit={async e => {
      e.preventDefault(); setBusy(true); setError(null)
      try { await call(`/api/discussions/${topicId}/comments`, 'POST', { body: text, parent_id: parentId ?? null }); setText(''); onDone() }
      catch (err) { setError(errorMessage(err)) } finally { setBusy(false) }
    }}>
      <Textarea rows={parentId ? 2 : 3} value={text} maxLength={L.commentMax} onChange={e => setText(e.target.value)} placeholder={placeholder} aria-label={parentId ? 'Reply' : 'Comment'} autoFocus={autoFocus} />
      {error && <div className="text-[12.5px] text-red-600" role="alert">{error}</div>}
      <div className="flex justify-end gap-2">
        {onCancel && <Btn type="button" size="sm" variant="secondary" onClick={onCancel}>Cancel</Btn>}
        <Btn type="submit" size="sm" disabled={busy || !text.trim()}>{busy ? 'Posting…' : submitLabel}</Btn>
      </div>
    </form>
  )
}

function CommentItem({ c, meId, isHr, canReply, author, myVote, onMsg }: {
  c: DiscussionComment; meId: string; isHr: boolean; canReply: boolean; author?: DiscussionAuthor; myVote: number; onMsg: (m: Msg) => void
}) {
  const router = useRouter()
  const [mode, setMode] = useState<'reply' | 'edit' | null>(null)
  const [draft, setDraft] = useState(c.body)
  const [busy, setBusy] = useState(false)
  const isAuthor = c.author_id === meId

  if (c.deleted_at) {
    return (
      <div className="text-[13px] italic text-gray-400 py-1" data-testid="comment" data-deleted="true">
        [{c.deleted_by === 'moderator' ? 'Comment removed by a moderator' : 'Comment deleted by its author'}]
      </div>
    )
  }
  const save = async () => {
    setBusy(true)
    try { await call(`/api/discussions/comments/${c.id}`, 'PATCH', { body: draft }); setMode(null); onMsg({ tone: 'ok', text: 'Comment updated.' }); router.refresh() }
    catch (e) { onMsg({ tone: 'err', text: errorMessage(e) }) } finally { setBusy(false) }
  }
  const remove = async () => {
    if (!confirm(isAuthor ? 'Delete your comment?' : 'Remove this comment? (moderation)')) return
    setBusy(true)
    try { await call(`/api/discussions/comments/${c.id}`, 'DELETE'); onMsg({ tone: 'ok', text: isAuthor ? 'Comment deleted.' : 'Comment removed.' }); router.refresh() }
    catch (e) { onMsg({ tone: 'err', text: errorMessage(e) }) } finally { setBusy(false) }
  }

  return (
    <div data-testid="comment">
      <div className="flex gap-3">
        <div className="flex-1 min-w-0">
          <AuthorLine author={author} at={c.created_at} edited={c.edited_at} you={isAuthor} small />
          {mode === 'edit' ? (
            <div className="mt-2 flex flex-col gap-2">
              <Textarea rows={3} value={draft} maxLength={L.commentMax} onChange={e => setDraft(e.target.value)} aria-label="Edit comment" />
              <div className="flex justify-end gap-2">
                <Btn size="sm" variant="secondary" onClick={() => { setMode(null); setDraft(c.body) }}>Cancel</Btn>
                <Btn size="sm" disabled={busy || !draft.trim()} onClick={save}>Save</Btn>
              </div>
            </div>
          ) : (
            <div className="mt-1.5 text-[13.5px] leading-relaxed text-gray-800 flex flex-col gap-2 break-words" data-testid="comment-body"><Markdown source={c.body} /></div>
          )}
          <div className="flex items-center gap-3 mt-1.5 text-[12px] font-semibold">
            <VoteWidget kind="comment" id={c.id} score={c.score} myVote={myVote as -1 | 0 | 1} own={isAuthor} layout="horizontal" />
            {canReply && <button className="text-gray-500 hover:text-[#D42020] cursor-pointer" onClick={() => setMode(mode === 'reply' ? null : 'reply')}>Reply</button>}
            {isAuthor && mode !== 'edit' && <button className="text-gray-500 hover:text-[#D42020] cursor-pointer" onClick={() => setMode('edit')}>Edit</button>}
            {(isAuthor || isHr) && <button className="cursor-pointer" style={{ color: '#D42020' }} disabled={busy} onClick={remove}>{isAuthor ? 'Delete' : 'Remove'}</button>}
          </div>
        </div>
      </div>
      {mode === 'reply' && (
        <div className="mt-2 ml-4 md:ml-10">
          <CommentComposer topicId={c.topic_id} parentId={c.id} placeholder={`Reply to ${author?.name ?? 'this comment'}…`} submitLabel="Reply" autoFocus
            onCancel={() => setMode(null)} onDone={() => { setMode(null); router.refresh() }} />
        </div>
      )}
    </div>
  )
}
