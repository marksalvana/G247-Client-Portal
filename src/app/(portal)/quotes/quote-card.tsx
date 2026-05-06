'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Btn } from '@/components/ui/form'
import { formatDate, formatCurrency } from '@/lib/utils'
import type { Quote } from '@/lib/monday/quotes'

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

export function isPendingQuoteStage(stage: string) {
  return stage === 'Initial Proposal' || stage === 'Proposal sent'
}

export function QuoteCard({ quote: q, isStaff }: { quote: Quote; isStaff: boolean }) {
  const router = useRouter()
  const [busy, setBusy]     = useState(false)
  const [actionErr, setErr] = useState<string | null>(null)

  const decide = async (action: 'approve' | 'reject') => {
    if (busy) return
    if (action === 'reject') {
      const note = window.prompt(`Reject "${q.name}" — leave a note for the team (optional):`, '')
      if (note === null) return
      await sendDecision(action, note)
      return
    }
    if (!window.confirm(`Approve "${q.name}" for ${q.currency ?? ''} ${formatCurrency(q.total ?? 0)}?`)) return
    await sendDecision(action, '')
  }

  const sendDecision = async (action: 'approve' | 'reject', comment: string) => {
    setBusy(true); setErr(null)
    try {
      const res = await fetch(`/api/monday/quote-decision/${q.mondayItemId}`, {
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
      setBusy(false)
    }
  }

  return (
    <Card>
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

      {actionErr && (
        <div className="mb-2 px-2.5 py-1.5 rounded-md bg-red-50 border border-red-200 text-[11.5px] text-red-700">
          {actionErr}
        </div>
      )}

      {isPendingQuoteStage(q.status) ? (
        <div className="flex gap-2">
          <Btn className="flex-1" onClick={() => decide('approve')} disabled={busy}>
            {busy ? '…' : '✓ Approve'}
          </Btn>
          <Btn variant="secondary" onClick={() => decide('reject')} disabled={busy}>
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
  )
}
