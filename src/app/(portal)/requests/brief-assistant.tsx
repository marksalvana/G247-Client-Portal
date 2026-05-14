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

// Collapsed-by-default accordion that sits below the Fillout form. The
// Fillout iframe is cross-origin so we can't pull values out of it —
// instead the user copies their brief summary (visible on the last step of
// Fillout's multi-step form) into the textarea here and runs Check / Improve.
export function BriefAssistant({ typeId, typeLabel, fastTrack }: {
  typeId: string
  typeLabel: string
  fastTrack: boolean
}) {
  const [open, setOpen]       = useState(false)
  const [draft, setDraft]     = useState('')
  const [loading, setLoading] = useState<Mode | null>(null)
  const [result, setResult]   = useState<BriefAssistResponse | null>(null)
  const [error, setError]     = useState<string | null>(null)

  async function run(mode: Mode) {
    if (!draft.trim()) { setError('Paste your brief summary first.'); return }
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
    <div className="rounded-xl border-[1.5px] border-[#e8e6e3] bg-white overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-[#faf9f8] transition-colors"
      >
        <span
          className="text-[9.5px] font-bold uppercase tracking-[1px] px-2 py-0.5 rounded-full flex-shrink-0"
          style={{ background: 'rgba(212,32,32,0.08)', color: '#D42020' }}
        >
          AI · beta
        </span>
        <div className="flex-1 min-w-0">
          <div className="text-[13.5px] font-bold leading-tight">Brief assistant</div>
          <div className="text-[11.5px] text-gray-500 leading-snug mt-0.5">
            Recommended on the form's last step — paste the brief summary here to spell-check and get suggestions before submitting.
          </div>
        </div>
        <span
          className="text-[12px] font-bold text-gray-400 flex-shrink-0 transition-transform"
          style={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)' }}
          aria-hidden
        >
          ▾
        </span>
      </button>

      {open && (
        <div className="px-4 pb-4 pt-1 border-t border-[#e8e6e3] flex flex-col gap-3">
          <Textarea
            rows={8}
            placeholder="Paste the brief summary from the form's last step here…"
            value={draft}
            onChange={e => setDraft(e.target.value)}
            disabled={loading !== null}
          />

          <div className="flex flex-wrap gap-2">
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
            <span className="ml-auto text-[11px] text-gray-400 self-center">
              Suggestions only — they don't submit anything for you.
            </span>
          </div>

          {error && (
            <div className="text-[12px] font-semibold" style={{ color: '#D42020' }}>{error}</div>
          )}

          {result && (
            <BriefFeedback result={result} onApplyRefined={t => { setDraft(t); setResult(null) }} />
          )}
        </div>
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
