'use client'

import { useState } from 'react'
import { Btn } from '@/components/ui/form'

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

export function BriefFeedback({
  result,
  onApplyRefined,
}: {
  result: BriefAssistResponse
  onApplyRefined: (text: string) => void
}) {
  return (
    <div className="flex flex-col gap-3">
      {result.summary && (
        <div className="text-[12.5px] text-gray-600 leading-snug">{result.summary}</div>
      )}

      {result.issues.length === 0 && !result.refined && (
        <div className="px-3 py-2.5 rounded-lg text-[12.5px] font-semibold text-green-700 bg-green-50 border border-green-200">
          ✓ Looks good — no issues found.
        </div>
      )}

      {result.issues.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {result.issues.map((issue, i) => <IssueRow key={i} issue={issue} />)}
        </div>
      )}

      {result.refined && (
        <RefinedDraft text={result.refined} onApply={onApplyRefined} />
      )}
    </div>
  )
}

function IssueRow({ issue }: { issue: BriefIssue }) {
  const colors = {
    warning: { border: '#D42020', bg: 'rgba(212,32,32,0.05)', text: '#D42020', icon: '!' },
    info:    { border: '#94a3b8', bg: '#f8fafc',              text: '#475569', icon: 'i' },
    success: { border: '#22a861', bg: 'rgba(34,168,97,0.06)', text: '#22a861', icon: '✓' },
  }[issue.severity]
  return (
    <div
      className="flex items-start gap-2.5 pl-3 pr-3 py-2 rounded-md border-l-[3px] text-[12.5px] leading-snug"
      style={{ borderLeftColor: colors.border, background: colors.bg }}
    >
      <span
        className="flex-shrink-0 inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] font-bold mt-0.5"
        style={{ background: colors.border, color: 'white' }}
        aria-hidden
      >
        {colors.icon}
      </span>
      <div className="flex-1 min-w-0">
        {issue.field && (
          <span
            className="inline-block text-[9.5px] font-bold uppercase tracking-[0.6px] mr-1.5 px-1.5 py-0.5 rounded"
            style={{ background: 'rgba(0,0,0,0.06)', color: colors.text }}
          >
            {issue.field}
          </span>
        )}
        <span style={{ color: '#1a1a1a' }}>{issue.message}</span>
      </div>
    </div>
  )
}

function RefinedDraft({ text, onApply }: { text: string; onApply: (t: string) => void }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      /* clipboard write can fail in unsupported browsers — silent */
    }
  }
  return (
    <div className="rounded-lg border-[1.5px] border-[#e8e6e3] bg-[#faf9f8] overflow-hidden">
      <div className="px-3 py-2 border-b border-[#e8e6e3] flex items-center justify-between">
        <span className="text-[10.5px] font-bold uppercase tracking-[1px] text-gray-500">Refined draft</span>
        <span className="text-[10px] text-gray-400">AI · review before pasting</span>
      </div>
      <pre className="px-3 py-2.5 text-[12.5px] leading-relaxed whitespace-pre-wrap break-words text-gray-700 max-h-[260px] overflow-y-auto font-sans">
        {text}
      </pre>
      <div className="px-3 py-2 border-t border-[#e8e6e3] flex items-center justify-end gap-2">
        <Btn size="sm" variant="secondary" onClick={() => onApply(text)}>
          Use as my draft
        </Btn>
        <Btn size="sm" onClick={copy}>
          {copied ? '✓ Copied' : 'Copy refined draft'}
        </Btn>
      </div>
    </div>
  )
}
