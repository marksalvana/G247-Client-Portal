'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card, StatCard } from '@/components/ui/card'
import { Btn, EmptyState } from '@/components/ui/form'
import { formatDate, formatCurrency } from '@/lib/utils'
import type { Quote } from '@/lib/monday/quotes'

type Filter = 'all' | 'pending' | 'won' | 'lost'

const STAGE_PILL: Record<string, { label: string; cls: string }> = {
  'Initial Proposal': { label: 'Initial Proposal', cls: 'bg-amber-100 text-amber-700' },
  'Proposal sent':    { label: 'Proposal sent',    cls: 'bg-purple-100 text-purple-700' },
  'Won':              { label: 'Approved',         cls: 'bg-green-100 text-green-700' },
  'Lost':             { label: 'Rejected',         cls: 'bg-red-50 text-red-600' },
}

function StagePill({ stage }: { stage: string }) {
  const cfg = STAGE_PILL[stage] ?? { label: stage || '—', cls: 'bg-gray-100 text-gray-500' }
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${cfg.cls}`}>
      {cfg.label}
    </span>
  )
}

function isPending(stage: string) {
  return stage === 'Initial Proposal' || stage === 'Proposal sent'
}

export function QuotesClient({ profile, quotes, error }: {
  profile: any
  quotes: Quote[]
  error: string | null
}) {
  const router = useRouter()
  const [busy, setBusy]       = useState<string | null>(null)
  const [actionErr, setErr]   = useState<string | null>(null)
  const [filter, setFilter]   = useState<Filter>('all')

  const isStaff = profile?.role === 'pm' || profile?.role === 'superadmin'

  const counts = useMemo(() => ({
    all:     quotes.length,
    pending: quotes.filter(q => isPending(q.status)).length,
    won:     quotes.filter(q => q.status === 'Won').length,
    lost:    quotes.filter(q => q.status === 'Lost').length,
  }), [quotes])

  const visible = useMemo(() => {
    if (filter === 'all')     return quotes
    if (filter === 'pending') return quotes.filter(q => isPending(q.status))
    if (filter === 'won')     return quotes.filter(q => q.status === 'Won')
    if (filter === 'lost')    return quotes.filter(q => q.status === 'Lost')
    return quotes
  }, [quotes, filter])

  const decide = async (q: Quote, action: 'approve' | 'reject') => {
    if (busy) return
    if (action === 'reject') {
      const note = window.prompt(`Reject "${q.name}" — leave a note for the team (optional):`, '')
      if (note === null) return
      await sendDecision(q.mondayItemId, 'reject', note)
      return
    }
    if (!window.confirm(`Approve "${q.name}" for ${q.currency ?? ''} ${formatCurrency(q.total ?? 0)}?`)) return
    await sendDecision(q.mondayItemId, 'approve', '')
  }

  const sendDecision = async (itemId: string, action: 'approve' | 'reject', comment: string) => {
    setBusy(itemId); setErr(null)
    try {
      const res = await fetch(`/api/monday/quote-decision/${itemId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, comment }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json?.error ?? `HTTP ${res.status}`)
      router.refresh()
    } catch (e: any) {
      setErr(e.message ?? 'Action failed')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <div className="mb-6">
        <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>
          {isStaff ? 'All client quotes' : 'Your quotes'}
        </div>
        <h1 className="text-xl md:text-2xl font-extrabold">Quotes &amp; Estimates</h1>
        <p className="text-[13px] text-gray-400 mt-1">
          {isStaff
            ? 'Approve, reject, and track every quote across all clients.'
            : 'Approve or reject quotes addressed to your email.'}
        </p>
      </div>

      {error && (
        <div className="mb-5 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-[13px] text-red-700">
          Couldn't load quotes: {error}
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 md:gap-3.5 mb-5">
        <StatCard label="All Quotes"     value={counts.all}     sub="total"               color="#1a1a1a" icon="◆" onClick={() => setFilter('all')} />
        <StatCard label="Awaiting You"   value={counts.pending} sub="action required"      color="#c97a10" icon="◷" onClick={() => setFilter('pending')} />
        <StatCard label="Approved"       value={counts.won}     sub="won"                  color="#22a861" icon="✓" onClick={() => setFilter('won')} />
        <StatCard label="Rejected"       value={counts.lost}    sub="lost"                 color="#D42020" icon="✕" onClick={() => setFilter('lost')} />
      </div>

      <div className="flex items-center gap-2 mb-4 flex-wrap">
        {(['all', 'pending', 'won', 'lost'] as Filter[]).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-full text-[12.5px] font-semibold border transition-colors ${
              filter === f
                ? 'bg-[#D42020] text-white border-[#D42020]'
                : 'bg-white text-gray-600 border-[#e8e6e3] hover:border-gray-400'
            }`}
          >
            {f === 'all' ? 'All' : f === 'pending' ? 'Awaiting You' : f === 'won' ? 'Approved' : 'Rejected'}
          </button>
        ))}
      </div>

      {actionErr && (
        <div className="mb-4 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-[12.5px] text-red-700">
          {actionErr}
        </div>
      )}

      {visible.length === 0 ? (
        <EmptyState
          icon="◆"
          message={
            quotes.length === 0
              ? (isStaff ? 'No quotes on the Monday board yet.' : 'No quotes addressed to your email yet.')
              : 'No quotes match this filter.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-[repeat(auto-fill,minmax(360px,1fr))] gap-4">
          {visible.map(q => (
            <Card key={q.mondayItemId}>
              <div className="flex justify-between items-start mb-3 gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-[1px] mb-0.5" style={{ color: '#D42020' }}>
                    Quote {q.quoteId ? `#${q.quoteId}` : `#${q.mondayItemId.slice(-6)}`}
                  </div>
                  <div className="text-[16px] font-bold leading-tight truncate">{q.name}</div>
                </div>
                <StagePill stage={q.status} />
              </div>

              {(isStaff && q.clientEmail) && (
                <div className="text-[12px] text-gray-400 mb-1.5 truncate">{q.clientEmail}</div>
              )}

              <div className="text-[26px] md:text-[28px] font-extrabold mb-3" style={{ color: q.status === 'Won' ? '#22a861' : q.status === 'Lost' ? '#9ca3af' : '#D42020' }}>
                {q.currency ? `${q.currency} ` : ''}{formatCurrency(q.total ?? 0)}
              </div>

              {q.projectSummary && (
                <div className="text-[12.5px] text-gray-500 mb-3 line-clamp-3 whitespace-pre-line">{q.projectSummary}</div>
              )}

              {q.lineItems.length > 0 && (
                <div className="border-t border-[#e8e6e3] pt-2.5 mb-3">
                  {q.lineItems.slice(0, 6).map(li => (
                    <div key={li.id} className="flex justify-between gap-3 text-[12.5px] mb-1">
                      <span className="text-gray-600 truncate">{li.description || '(line item)'}</span>
                      <span className="font-semibold whitespace-nowrap">{li.subtotal != null ? formatCurrency(li.subtotal) : '—'}</span>
                    </div>
                  ))}
                  {q.lineItems.length > 6 && (
                    <div className="text-[11.5px] text-gray-400 mt-1">+{q.lineItems.length - 6} more lines</div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-gray-400 mb-3">
                {q.quoteDate    && <span>Quote {formatDate(q.quoteDate, { day: 'numeric', month: 'short', year: 'numeric' })}</span>}
                {q.sentDate     && <span>Sent {formatDate(q.sentDate, { day: 'numeric', month: 'short' })}</span>}
                {q.estLeadtime  && <span>Lead time: {q.estLeadtime}</span>}
                {q.decisionDate && <span>Decided {formatDate(q.decisionDate, { day: 'numeric', month: 'short' })}</span>}
              </div>

              {q.files.length > 0 && (
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {q.files.map((f, i) => (
                    <a key={i} href={f.url} target="_blank" rel="noopener noreferrer"
                      className="text-[11.5px] font-semibold px-2 py-1 rounded-md bg-[#faf9f8] border border-[#e8e6e3] hover:border-[#D42020] hover:text-[#D42020] truncate max-w-[180px]">
                      📎 {f.name}
                    </a>
                  ))}
                </div>
              )}

              {isPending(q.status) ? (
                <div className="flex gap-2">
                  <Btn className="flex-1" onClick={() => decide(q, 'approve')} disabled={busy === q.mondayItemId}>
                    {busy === q.mondayItemId ? '…' : '✓ Approve'}
                  </Btn>
                  <Btn variant="secondary" onClick={() => decide(q, 'reject')} disabled={busy === q.mondayItemId}>
                    Reject
                  </Btn>
                </div>
              ) : q.status === 'Won' ? (
                <div className="px-3 py-2 bg-green-50 rounded-lg text-[13px] font-semibold text-green-700 text-center">✓ Approved</div>
              ) : q.status === 'Lost' ? (
                <div className="px-3 py-2 bg-red-50 rounded-lg text-[13px] font-semibold text-red-700 text-center">✕ Rejected</div>
              ) : (
                <div className="px-3 py-2 bg-gray-50 rounded-lg text-[13px] font-semibold text-gray-500 text-center">{q.status || '—'}</div>
              )}

              {q.link && isStaff && (
                <a href={q.link} target="_blank" rel="noopener noreferrer"
                  className="block text-center text-[11.5px] font-semibold mt-2 text-gray-400 hover:text-[#D42020]">
                  Open in Monday ↗
                </a>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
