// The signed-in person's own (shared) performance reviews. Used on the
// employee's My Reviews page and HR's "My reviews" tab. No client hooks.
import Link from 'next/link'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/form'
import { fmtShort } from '@/lib/lms/shared'
import { ratingInfo, reviewStage, reviewTypeLabel } from '@/lib/performance/shared'
import type { PerformanceReview } from '@/types'
import { RatingBadge, RatingDots, StagePill, fmtPeriod } from './review-ui'

export function MyReviews({ reviews }: { reviews: PerformanceReview[] }) {
  const latest = reviews[0]
  const info = ratingInfo(latest?.overall_rating)
  const toAck = reviews.filter(r => reviewStage(r) === 'awaiting_ack').length
  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-4">
      <Card className="!p-0 overflow-hidden self-start">
        <div className="px-5 py-4 border-b border-[#e8e6e3]"><h2 className="text-[15px] font-bold">My performance reviews</h2></div>
        {reviews.length === 0 ? <EmptyState icon="★" message="No performance reviews yet" sub="When HR shares a review with you, it appears here." /> : reviews.map(r => (
          <Link key={r.id} href={`/employee/performance/${r.id}`} className="flex items-center gap-4 px-5 py-3.5 border-b border-[#f0eeed] last:border-0 no-underline text-inherit hover:bg-[#faf9f8] flex-wrap" data-testid="my-review-row">
            <div className="flex-1 min-w-[200px]">
              <div className="text-[14px] font-bold">{reviewTypeLabel(r.review_type)}</div>
              <div className="text-[12px] text-gray-400">{fmtPeriod(r)} · reviewed {fmtShort(r.review_date)} by {r.reviewer_name}</div>
            </div>
            <RatingBadge value={r.overall_rating} />
            <StagePill review={r} />
            <span className="text-[12.5px] font-bold" style={{ color: '#D42020' }}>{reviewStage(r) === 'awaiting_ack' ? 'Review & acknowledge →' : 'View →'}</span>
          </Link>
        ))}
      </Card>
      <Card className="self-start" data-testid="my-reviews-summary">
        <h2 className="text-[15px] font-bold mb-3">Latest review</h2>
        {latest ? (
          <>
            <div className="flex items-center gap-3">
              <div className="text-[34px] font-extrabold leading-none" style={{ color: info?.color }}>{latest.overall_rating}<span className="text-[14px] opacity-60">/5</span></div>
              <div><div className="font-bold text-[14px]" style={{ color: info?.color }}>{info?.label}</div><RatingDots value={latest.overall_rating} /></div>
            </div>
            <div className="text-[12.5px] text-gray-500 mt-2">{reviewTypeLabel(latest.review_type)} · {fmtShort(latest.review_date)}</div>
            {toAck > 0 && <div className="mt-3 rounded-lg px-3 py-2 text-[12.5px] font-semibold" style={{ background: '#fef3c7', color: '#92400e' }}>{toAck} review{toAck === 1 ? '' : 's'} waiting for your acknowledgement.</div>}
          </>
        ) : <p className="text-[13px] text-gray-400">Nothing shared with you yet.</p>}
        <p className="text-[11.5px] text-gray-400 mt-4">Reviews are recorded by HR after your review meeting. Acknowledging a review confirms you’ve read it — you can add your own comments.</p>
      </Card>
    </div>
  )
}
