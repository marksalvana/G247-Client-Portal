'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Btn, Textarea } from '@/components/ui/form'
import { errorMessage } from '@/lib/lms/shared'
import { REVIEW_LIMITS as L } from '@/lib/performance/shared'

export function AcknowledgeCard({ reviewId }: { reviewId: string }) {
  const router = useRouter()
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null)
    try {
      const res = await fetch(`/api/performance/${reviewId}/acknowledge`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ comment }) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json?.error ?? `Request failed (${res.status})`)
      router.refresh()
    } catch (err) { setError(errorMessage(err)); setBusy(false) }
  }
  return (
    <Card className="self-start !border-[#fcd34d]" data-testid="acknowledge-card">
      <h2 className="text-[15px] font-bold mb-1">Acknowledge this review</h2>
      <p className="text-[12.5px] text-gray-500 mb-3">Acknowledging confirms you’ve read the review — it doesn’t mean you agree with everything. Add any comments you’d like HR to keep with it.</p>
      <form onSubmit={submit} className="flex flex-col gap-2.5">
        <Textarea rows={4} value={comment} maxLength={L.commentMax} onChange={e => setComment(e.target.value)} aria-label="Your comments"
          placeholder="Optional — your response, context, or anything you’d like to discuss" />
        <div className="text-[11px] text-gray-400 text-right -mt-1">{comment.length}/{L.commentMax}</div>
        {error && <div className="text-[13px] text-red-600 bg-red-50 rounded-lg px-3 py-2" role="alert">{error}</div>}
        <Btn type="submit" disabled={busy}>{busy ? 'Saving…' : 'I’ve read this review'}</Btn>
      </form>
    </Card>
  )
}
