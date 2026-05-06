'use client'

import { useMemo, useState } from 'react'
import { StatCard } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/form'
import type { Quote } from '@/lib/monday/quotes'
import { QuoteCard, isPendingQuoteStage } from './quote-card'

type Filter = 'all' | 'pending' | 'won' | 'lost'

export function QuotesClient({ profile, quotes, error }: {
  profile: any
  quotes: Quote[]
  error: string | null
}) {
  const [filter, setFilter] = useState<Filter>('all')

  const isStaff = profile?.role === 'pm' || profile?.role === 'superadmin'

  const counts = useMemo(() => ({
    all:     quotes.length,
    pending: quotes.filter(q => isPendingQuoteStage(q.status)).length,
    won:     quotes.filter(q => q.status === 'Won').length,
    lost:    quotes.filter(q => q.status === 'Lost').length,
  }), [quotes])

  const visible = useMemo(() => {
    if (filter === 'pending') return quotes.filter(q => isPendingQuoteStage(q.status))
    if (filter === 'won')     return quotes.filter(q => q.status === 'Won')
    if (filter === 'lost')    return quotes.filter(q => q.status === 'Lost')
    return quotes
  }, [quotes, filter])

  // Header / shell now lives on page.tsx so it renders before Monday data;
  // this component only owns the data-driven block beneath it.
  return (
    <>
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
            <QuoteCard key={q.mondayItemId} quote={q} isStaff={isStaff} />
          ))}
        </div>
      )}
    </>
  )
}
