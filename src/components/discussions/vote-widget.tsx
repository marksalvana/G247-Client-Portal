'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'

// ▲ score ▼ — optimistic; reverts if the server rejects the vote.
export function VoteWidget({ kind, id, score, myVote, own, layout = 'vertical' }: {
  kind: 'topic' | 'comment'; id: string; score: number; myVote: -1 | 0 | 1; own: boolean; layout?: 'vertical' | 'horizontal'
}) {
  const [state, setState] = useState({ score, myVote })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const vote = async (dir: 1 | -1) => {
    if (own || busy) return
    const next = (state.myVote === dir ? 0 : dir) as -1 | 0 | 1
    const prev = state
    setState({ myVote: next, score: state.score - state.myVote + next }); setBusy(true); setError(null)
    try {
      const res = await fetch('/api/discussions/vote', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [kind === 'topic' ? 'topic_id' : 'comment_id']: id, value: next }) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json?.error ?? 'Vote failed')
      setState({ myVote: json.my_vote, score: json.score })
    } catch (e) { setState(prev); setError(e instanceof Error ? e.message : 'Vote failed') } finally { setBusy(false) }
  }

  const btn = (dir: 1 | -1) => {
    const on = state.myVote === dir
    return (
      <button type="button" onClick={() => vote(dir)} disabled={own || busy} aria-pressed={on}
        aria-label={dir === 1 ? 'Upvote' : 'Downvote'} title={own ? 'You can’t vote on your own post' : dir === 1 ? 'Upvote' : 'Downvote'}
        className={cn('w-7 h-7 rounded-md flex items-center justify-center text-[13px] transition-colors',
          own ? 'text-gray-300 cursor-not-allowed' : 'cursor-pointer hover:bg-[#f0eeed]')}
        style={on ? { color: dir === 1 ? '#D42020' : '#2563eb', background: dir === 1 ? '#fee2e2' : '#dbeafe' } : !own ? { color: '#9ca3af' } : undefined}>
        {dir === 1 ? '▲' : '▼'}
      </button>
    )
  }

  return (
    <div className={cn('flex items-center flex-shrink-0', layout === 'vertical' ? 'flex-col' : 'flex-row gap-0.5')} data-testid={`vote-${kind}`} title={error ?? undefined}>
      {btn(1)}
      <span className="text-[13px] font-extrabold min-w-[22px] text-center tabular-nums" data-testid="score"
        style={{ color: state.myVote === 1 ? '#D42020' : state.myVote === -1 ? '#2563eb' : '#374151' }}>{state.score}</span>
      {btn(-1)}
      {error && <span className="sr-only" role="alert">{error}</span>}
    </div>
  )
}
