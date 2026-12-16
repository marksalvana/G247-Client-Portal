// Read-only performance review display, shared by the employee's view, HR's
// view of a shared review, and the HR editor's preview. No client hooks.
import { Card } from '@/components/ui/card'
import { When } from '@/components/ui/when'
import { fmtShort } from '@/lib/lms/shared'
import { COMPETENCIES, REVIEW_STAGE_STYLES, REVIEW_TEXT_FIELDS, competencyAverage, ratingInfo, reviewStage, reviewTypeLabel } from '@/lib/performance/shared'
import type { PerformanceReview } from '@/types'

export const fmtPeriod = (r: Pick<PerformanceReview, 'period_start' | 'period_end'>) => `${fmtShort(r.period_start)} – ${fmtShort(r.period_end)}`

export function RatingDots({ value, size = 10 }: { value: number | null | undefined; size?: number }) {
  const info = ratingInfo(value)
  return (
    <span className="inline-flex gap-1 align-middle" aria-label={info ? `${value} out of 5` : 'Not rated'}>
      {[1, 2, 3, 4, 5].map(i => (
        <span key={i} className="rounded-full" style={{ width: size, height: size, background: info && i <= info.value ? info.color : '#e8e6e3' }} />
      ))}
    </span>
  )
}

export function RatingBadge({ value }: { value: number | null | undefined }) {
  const info = ratingInfo(value)
  if (!info) return <span className="text-gray-300 text-[12px]">Not rated</span>
  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11.5px] font-bold whitespace-nowrap" style={{ background: info.bg, color: info.color }} data-testid="rating-badge">
      {info.value} · {info.label}
    </span>
  )
}

export function StagePill({ review }: { review: Pick<PerformanceReview, 'status' | 'acknowledged_at'> }) {
  const s = REVIEW_STAGE_STYLES[reviewStage(review)]
  return <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap" style={{ background: s.bg, color: s.fg }} data-testid="review-stage">{s.label}</span>
}

type SheetReview = Pick<PerformanceReview, 'review_type' | 'period_start' | 'period_end' | 'review_date' | 'reviewer_name' | 'overall_rating'
  | 'ratings' | 'summary' | 'strengths' | 'improvements' | 'goals' | 'acknowledged_at' | 'employee_comment'>

export function ReviewSheet({ review: r }: { review: SheetReview }) {
  const overall = ratingInfo(r.overall_rating)
  const avg = competencyAverage(r.ratings)
  return (
    <div className="flex flex-col gap-4" data-testid="review-sheet">
      <Card>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-[13px]">
          {[['Review', reviewTypeLabel(r.review_type)], ['Period', fmtPeriod(r)], ['Review date', fmtShort(r.review_date)], ['Reviewer', r.reviewer_name]].map(([l, v]) => (
            <div key={l}><div className="text-[11px] font-bold uppercase tracking-wide text-gray-400">{l}</div><div className="font-semibold mt-0.5">{v}</div></div>
          ))}
        </div>
        <div className="mt-5 rounded-xl px-5 py-4 flex items-center gap-4 flex-wrap" style={{ background: overall?.bg ?? '#f4f3f1' }} data-testid="overall-rating">
          <div className="text-[40px] font-extrabold leading-none" style={{ color: overall?.color ?? '#9ca3af' }}>{overall?.value ?? '—'}<span className="text-[16px] font-bold opacity-60">/5</span></div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wide" style={{ color: overall?.color ?? '#6b7280' }}>Overall rating</div>
            <div className="text-[17px] font-extrabold" style={{ color: overall?.color ?? '#6b7280' }}>{overall?.label ?? 'Not rated yet'}</div>
          </div>
        </div>
      </Card>

      <Card>
        <div className="flex items-baseline justify-between mb-2">
          <h2 className="text-[15px] font-bold">Competencies</h2>
          {avg != null && <span className="text-[12px] text-gray-400">Average {avg}/5</span>}
        </div>
        {COMPETENCIES.map(c => {
          const v = r.ratings?.[c.id]
          return (
            <div key={c.id} className="flex items-center gap-x-3 gap-y-1 py-2.5 border-b border-[#f0eeed] last:border-0 flex-wrap" data-testid={`competency-${c.id}`}>
              <div className="flex-1 min-w-[200px]"><div className="text-[13.5px] font-semibold">{c.label}</div><div className="text-[11.5px] text-gray-400">{c.hint}</div></div>
              <div className="flex items-center gap-3">
                <RatingDots value={v} />
                <span className="text-[12px] font-semibold sm:w-40 sm:text-right" style={{ color: ratingInfo(v)?.color ?? '#9ca3af' }}>{ratingInfo(v)?.label ?? 'Not rated'}</span>
              </div>
            </div>
          )
        })}
      </Card>

      <Card>
        {REVIEW_TEXT_FIELDS.map(f => (
          <div key={f.id} className="py-3 border-b border-[#f0eeed] last:border-0 first:pt-0" data-testid={`review-${f.id}`}>
            <h3 className="text-[12px] font-bold uppercase tracking-[0.8px] text-gray-500 mb-1">{f.label}</h3>
            {r[f.id] ? <p className="text-[13.5px] whitespace-pre-wrap break-words text-gray-800">{r[f.id]}</p> : <p className="text-[13px] text-gray-400">—</p>}
          </div>
        ))}
      </Card>

      {r.acknowledged_at && (
        <Card className="!border-[#bbf7d0]" data-testid="acknowledgement">
          <div className="text-[11px] font-bold uppercase tracking-[1px] mb-1" style={{ color: '#15803d' }}>Acknowledged by the employee · <When iso={r.acknowledged_at} dateOnly /></div>
          {r.employee_comment ? <p className="text-[13.5px] whitespace-pre-wrap break-words">“{r.employee_comment}”</p> : <p className="text-[13px] text-gray-400">No comment added.</p>}
        </Card>
      )}
    </div>
  )
}
