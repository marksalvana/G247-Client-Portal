// Performance reviews: labels and helpers shared by server and client.
import type { PerformanceReview, ReviewType } from '@/types'

export const REVIEW_TYPES: { id: ReviewType; label: string }[] = [
  { id: 'probation', label: 'Probation review' },
  { id: 'quarterly', label: 'Quarterly check-in' },
  { id: 'mid_year',  label: 'Mid-year review' },
  { id: 'annual',    label: 'Annual review' },
  { id: 'ad_hoc',    label: 'Ad hoc review' },
]
export const REVIEW_TYPE_IDS = REVIEW_TYPES.map(t => t.id)
export const reviewTypeLabel = (id: string) => REVIEW_TYPES.find(t => t.id === id)?.label ?? id

export const RATING_SCALE: { value: number; label: string; color: string; bg: string }[] = [
  { value: 1, label: 'Unsatisfactory',         color: '#b91c1c', bg: '#fee2e2' },
  { value: 2, label: 'Needs improvement',      color: '#c2410c', bg: '#ffedd5' },
  { value: 3, label: 'Meets expectations',     color: '#1d4ed8', bg: '#dbeafe' },
  { value: 4, label: 'Exceeds expectations',   color: '#15803d', bg: '#dcfce7' },
  { value: 5, label: 'Outstanding',            color: '#7c3aed', bg: '#ede9fe' },
]
export const ratingInfo = (v: number | null | undefined) => RATING_SCALE.find(r => r.value === v) ?? null

export const COMPETENCIES: { id: string; label: string; hint: string }[] = [
  { id: 'quality',       label: 'Quality of work',              hint: 'Accuracy, attention to detail, craft.' },
  { id: 'productivity',  label: 'Productivity & reliability',   hint: 'Meets deadlines, manages workload, dependable.' },
  { id: 'communication', label: 'Communication',                hint: 'Clear with colleagues and clients, listens, keeps people informed.' },
  { id: 'teamwork',      label: 'Teamwork & collaboration',     hint: 'Supports others, shares knowledge, gives and takes feedback.' },
  { id: 'initiative',    label: 'Initiative & problem solving', hint: 'Takes ownership, suggests improvements, solves problems.' },
]
export const COMPETENCY_IDS = COMPETENCIES.map(c => c.id)

export type ReviewStage = 'draft' | 'awaiting_ack' | 'acknowledged'
export const reviewStage = (r: Pick<PerformanceReview, 'status' | 'acknowledged_at'>): ReviewStage =>
  r.status === 'draft' ? 'draft' : r.acknowledged_at ? 'acknowledged' : 'awaiting_ack'

export const REVIEW_STAGE_STYLES: Record<ReviewStage, { label: string; bg: string; fg: string }> = {
  draft:        { label: 'Draft',                    bg: '#f3f4f6', fg: '#4b5563' },
  awaiting_ack: { label: 'Awaiting acknowledgement', bg: '#fef3c7', fg: '#b45309' },
  acknowledged: { label: 'Acknowledged',             bg: '#dcfce7', fg: '#15803d' },
}

export const REVIEW_TEXT_FIELDS: { id: 'summary' | 'strengths' | 'improvements' | 'goals'; label: string; placeholder: string }[] = [
  { id: 'summary',      label: 'Overall summary',        placeholder: 'How the period went overall — required before sharing.' },
  { id: 'strengths',    label: 'Strengths',              placeholder: 'What they did well, with examples.' },
  { id: 'improvements', label: 'Areas for improvement',  placeholder: 'What to work on, with examples and support offered.' },
  { id: 'goals',        label: 'Goals for next period',  placeholder: 'Specific, measurable goals and how progress will be checked.' },
]

export const REVIEW_LIMITS = { textMax: 5000, commentMax: 2000 } as const

// Average of the competency ratings given (null when none).
export function competencyAverage(ratings: Record<string, number> | null | undefined) {
  const vals = COMPETENCY_IDS.map(id => ratings?.[id]).filter((v): v is number => typeof v === 'number')
  return vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null
}
