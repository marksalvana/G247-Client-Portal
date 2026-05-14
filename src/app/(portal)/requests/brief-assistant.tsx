'use client'

import { useState } from 'react'
import { Btn, Textarea } from '@/components/ui/form'
import { BriefFeedback } from './brief-feedback'

type BriefIssue = {
  field?: string
  severity: 'warning' | 'info' | 'success'
  message: string
}

type BriefAssistResponse = {
  summary: string
  issues: BriefIssue[]
  refined?: string
}

type Mode = 'check' | 'improve'

export function BriefAssistant({ typeId, typeLabel, fastTrack }: {
  typeId: string
  typeLabel: string
  fastTrack: boolean
}) {
  const [draft, setDraft]     = useState('')
  const [loading, setLoading] = useState<Mode | null>(null)
  const [result, setResult]   = useState<BriefAssistResponse | null>(null)
  const [error, setError]     = useState<string | null>(null)

  async function run(mode: Mode) {
    if (!draft.trim()) { setError('Type your draft first.'); return }
    setLoading(mode); setError(null); setResult(null)
    try {
      const res = await fetch(`/api/ai/${mode}-brief`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          requestType:      typeId,
          requestTypeLabel: typeLabel,
          fastTrack,
          draft,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json?.error ?? `HTTP ${res.status}`)
      setResult(json as BriefAssistResponse)
    } catch (e: any) {
      setError(e.message ?? 'AI request failed')
    } finally {
      setLoading(null)
    }
  }

  return (
    <div className="rounded-xl border-[1.5px] border-[#e8e6e3] bg-white p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="text-[13.5px] font-bold">Brief assistant</div>
        <span
          className="text-[9.5px] font-bold uppercase tracking-[1px] px-2 py-0.5 rounded-full"
          style={{ background: 'rgba(212,32,32,0.08)', color: '#D42020' }}
        >
          AI · beta
        </span>
      </div>
      <p className="text-[12px] text-gray-500 leading-snug">
        Draft your brief here, then run a check or get suggestions. When you're happy with it, paste the final text into the form on the right.
      </p>

      <Textarea
        rows={10}
        placeholder="Paste or type your brief here…"
        value={draft}
        onChange={e => setDraft(e.target.value)}
        disabled={loading !== null}
      />

      <div className="flex gap-2">
        <Btn
          size="sm"
          variant="secondary"
          onClick={() => run('check')}
          disabled={loading !== null}
        >
          {loading === 'check' ? <><Spinner /> Checking…</> : 'Check my brief'}
        </Btn>
        <Btn
          size="sm"
          onClick={() => run('improve')}
          disabled={loading !== null}
        >
          {loading === 'improve' ? <><Spinner /> Improving…</> : 'Improve my brief'}
        </Btn>
      </div>

      {error && (
        <div className="text-[12px] font-semibold" style={{ color: '#D42020' }}>{error}</div>
      )}

      {result && (
        <BriefFeedback result={result} onApplyRefined={t => { setDraft(t); setResult(null) }} />
      )}
    </div>
  )
}

function Spinner() {
  return (
    <svg className="animate-spin h-3.5 w-3.5 inline-block mr-1.5 align-[-2px]" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}
