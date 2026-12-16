'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Btn, EmptyState, Textarea } from '@/components/ui/form'
import { Avatar } from '@/components/ui/avatar'
import { errorMessage, fmtShort } from '@/lib/lms/shared'
import { finalScore, wordCount, type EssayGrade } from '@/lib/lms/quiz'

export type ReviewAttempt = {
  id: string; user_id: string; course_id: string; status: 'graded' | 'pending_review'; created_at: string
  answers: Record<string, number | string>; mc_results: Record<string, boolean>; essay_grades: Record<string, EssayGrade>
  mc_correct: number | null; question_count: number | null; score: number | null; passed: boolean
  feedback: string | null; reviewed_by: string | null; reviewed_at: string | null
}
type Person = { id: string; name: string; email: string; avatar_initials: string; job_title?: string | null }
type Course = { id: string; title: string; pass_score: number }
type Question = { id: string; course_id: string; question: string; question_type: 'multiple_choice' | 'essay'; options: string[]; min_words: number | null; sort_order: number }
type Key = { question_id: string; correct_index: number | null; rubric: string | null }

export function ReviewsClient({ meId, pending, recent, people, courses, questions, keys }: {
  meId: string; pending: ReviewAttempt[]; recent: ReviewAttempt[]; people: Person[]; courses: Course[]; questions: Question[]; keys: Key[]
}) {
  const [open, setOpen] = useState<string | null>(pending[0]?.id ?? null)
  const personById = new Map(people.map(p => [p.id, p]))
  const courseById = new Map(courses.map(c => [c.id, c]))
  const keyById = new Map(keys.map(k => [k.question_id, k]))

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <div className="mb-6">
        <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>Training Management</div>
        <h1 className="text-xl md:text-2xl font-extrabold">Quiz Reviews</h1>
        <p className="text-[13px] text-gray-400 mt-1">Review essay answers. Each question counts equally; the training completes when the quiz is passed.</p>
      </div>

      <h2 className="text-[13px] font-bold uppercase tracking-[1px] text-gray-500 mb-3">Waiting for review · {pending.length}</h2>
      <div className="flex flex-col gap-3 mb-8">
        {pending.length === 0 && <Card><EmptyState icon="✓" message="Nothing to review" sub="Essay answers appear here when employees submit a quiz." /></Card>}
        {pending.map(a => (
          <ReviewCard key={a.id} attempt={a} person={personById.get(a.user_id)} course={courseById.get(a.course_id)}
            questions={questions.filter(q => q.course_id === a.course_id)} keyById={keyById}
            own={a.user_id === meId} open={open === a.id} onToggle={() => setOpen(open === a.id ? null : a.id)} />
        ))}
      </div>

      <h2 className="text-[13px] font-bold uppercase tracking-[1px] text-gray-500 mb-3">Recently reviewed</h2>
      <Card className="!p-0 overflow-hidden">
        {recent.length === 0 ? <div className="px-5 py-6 text-[13px] text-gray-400">No reviews yet.</div> : recent.map(a => (
          <div key={a.id} className="flex items-center gap-3 px-5 py-3 border-b border-[#f0eeed] last:border-0 text-[13px]" data-testid="reviewed-row">
            <div className="flex-1 min-w-0">
              <span className="font-semibold">{personById.get(a.user_id)?.name ?? 'Unknown'}</span>
              <span className="text-gray-400"> · {courseById.get(a.course_id)?.title}</span>
              <div className="text-[11.5px] text-gray-400">Reviewed {fmtShort(a.reviewed_at)} by {a.reviewed_by ? personById.get(a.reviewed_by)?.name ?? '—' : '—'}</div>
            </div>
            <span className="font-bold">{a.score}%</span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold" style={a.passed ? { background: '#dcfce7', color: '#15803d' } : { background: '#fee2e2', color: '#b91c1c' }}>{a.passed ? 'Passed' : 'Not passed'}</span>
          </div>
        ))}
      </Card>
    </div>
  )
}

function ReviewCard({ attempt: a, person, course, questions, keyById, own, open, onToggle }: {
  attempt: ReviewAttempt; person?: Person; course?: Course; questions: Question[]; keyById: Map<string, Key>
  own: boolean; open: boolean; onToggle: () => void
}) {
  const router = useRouter()
  const essays = questions.filter(q => q.question_type === 'essay' && q.id in (a.answers ?? {}))
  const mcs = questions.filter(q => q.question_type !== 'essay')
  const [grades, setGrades] = useState<Record<string, { accepted: boolean | null; feedback: string }>>(
    Object.fromEntries(essays.map(q => [q.id, { accepted: null, feedback: '' }])))
  const [overall, setOverall] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const decided = Object.fromEntries(Object.entries(grades).filter(([, g]) => g.accepted !== null).map(([id, g]) => [id, { accepted: !!g.accepted }]))
  const allDecided = essays.every(q => grades[q.id]?.accepted !== null)
  const missingFeedback = essays.some(q => grades[q.id]?.accepted === false && !grades[q.id].feedback.trim())
  const projected = finalScore(a.mc_correct ?? 0, decided, a.question_count ?? questions.length)
  const passScore = course?.pass_score ?? 100

  const submit = async () => {
    setBusy(true); setError(null)
    try {
      const res = await fetch(`/api/lms/admin/attempts/${a.id}/review`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grades: Object.fromEntries(essays.map(q => [q.id, { accepted: grades[q.id].accepted, feedback: grades[q.id].feedback }])), feedback: overall }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error ?? 'Review failed')
      router.refresh()
    } catch (e) { setError(errorMessage(e)); setBusy(false) }
  }

  return (
    <Card data-testid="review-card">
      <button onClick={onToggle} className="w-full flex items-center gap-3 text-left cursor-pointer">
        <Avatar initials={person?.avatar_initials ?? '?'} size="sm" color="#1a1a1a" />
        <div className="flex-1 min-w-0">
          <div className="text-[14px] font-bold">{person?.name ?? 'Unknown'} <span className="font-normal text-gray-400">· {course?.title}</span></div>
          <div className="text-[12px] text-gray-400">Submitted {fmtShort(a.created_at)} · {essays.length} essay{essays.length === 1 ? '' : 's'} to review · multiple choice {a.mc_correct ?? 0}/{mcs.length}</div>
        </div>
        <span className="text-[12.5px] font-bold" style={{ color: '#D42020' }}>{open ? 'Hide' : 'Review'} {open ? '▴' : '▾'}</span>
      </button>

      {open && (
        <div className="mt-5 pt-5 border-t border-[#e8e6e3] flex flex-col gap-5">
          {own && <div className="text-[12.5px] text-gray-500 bg-[#faf9f8] rounded-lg px-3 py-2">This is your own attempt — another HR reviewer must review it.</div>}
          {mcs.length > 0 && (
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wide text-gray-400 mb-1.5">Multiple choice (auto-graded)</div>
              <div className="flex flex-col gap-1 text-[12.5px]">
                {mcs.map(q => {
                  const ans = a.answers?.[q.id] as number | undefined
                  const ok = a.mc_results?.[q.id]
                  return (
                    <div key={q.id} className="flex gap-2">
                      <span style={{ color: ok ? '#15803d' : '#b91c1c' }}>{ok ? '✓' : '✗'}</span>
                      <span className="text-gray-600">{q.question} — <b>{ans !== undefined ? q.options[ans] : 'no answer'}</b>
                        {!ok && keyById.get(q.id)?.correct_index != null && <span className="text-gray-400"> (correct: {q.options[keyById.get(q.id)!.correct_index!]})</span>}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
          {essays.map((q, i) => {
            const text = String(a.answers?.[q.id] ?? '')
            const g = grades[q.id]
            const rubric = keyById.get(q.id)?.rubric
            return (
              <div key={q.id} data-testid="essay-review">
                <div className="text-[11px] font-bold uppercase tracking-wide text-gray-400 mb-1">Essay {i + 1}</div>
                <div className="text-[14px] font-bold mb-2">{q.question}</div>
                {rubric && <div className="text-[12.5px] rounded-lg px-3 py-2 mb-2" style={{ background: '#f5f3ff', color: '#5b21b6' }}><b>Guidance:</b> {rubric}</div>}
                <div className="rounded-lg border-[1.5px] border-[#e8e6e3] bg-[#faf9f8] px-3.5 py-2.5 text-[13.5px] whitespace-pre-wrap" data-testid="essay-answer">{text}</div>
                <div className="text-[11.5px] text-gray-400 mt-1">{wordCount(text)} words{q.min_words ? ` (minimum ${q.min_words})` : ''}</div>
                {!own && (
                  <div className="mt-2.5 flex flex-col gap-2">
                    <div className="flex gap-2">
                      {([[true, '✓ Accept'], [false, '✗ Needs revision']] as const).map(([val, label]) => (
                        <button key={label} type="button" onClick={() => setGrades({ ...grades, [q.id]: { ...g, accepted: val } })}
                          className="px-3.5 py-1.5 rounded-lg text-[12.5px] font-semibold border-[1.5px] cursor-pointer"
                          style={g.accepted === val ? (val ? { background: '#22a861', borderColor: '#22a861', color: 'white' } : { background: '#D42020', borderColor: '#D42020', color: 'white' }) : { borderColor: '#e8e6e3' }}>
                          {label}
                        </button>
                      ))}
                    </div>
                    <Textarea rows={2} value={g.feedback} aria-label={`Feedback for essay ${i + 1}`}
                      onChange={e => setGrades({ ...grades, [q.id]: { ...g, feedback: e.target.value } })}
                      placeholder={g.accepted === false ? 'Required — explain what to improve' : 'Feedback for the employee (optional)'} />
                  </div>
                )}
              </div>
            )
          })}
          {!own && (
            <>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wide text-gray-400 mb-1">Overall feedback (optional)</div>
                <Textarea rows={2} value={overall} onChange={e => setOverall(e.target.value)} aria-label="Overall feedback" />
              </div>
              <div className="flex items-center justify-between gap-3 flex-wrap rounded-xl bg-[#faf9f8] px-4 py-3">
                <div className="text-[13px]" data-testid="projected-score">
                  {allDecided
                    ? <>Final score <b>{projected}%</b> — <b style={{ color: projected >= passScore ? '#15803d' : '#b91c1c' }}>{projected >= passScore ? 'passes' : 'does not pass'}</b> (pass mark {passScore}%)</>
                    : <span className="text-gray-500">Mark every essay to see the final score.</span>}
                </div>
                <Btn onClick={submit} disabled={busy || !allDecided || missingFeedback}>{busy ? 'Saving…' : 'Submit review'}</Btn>
              </div>
              {missingFeedback && <div className="text-[12px] text-amber-700 -mt-3">Add feedback for answers that need revision.</div>}
              {error && <div className="text-[13px] text-red-600" role="alert">{error}</div>}
            </>
          )}
          <Link href={`/employee/admin/people/${a.user_id}`} className="text-[12px] font-semibold self-start" style={{ color: '#D42020' }}>{person?.name}&apos;s training record →</Link>
        </div>
      )}
    </Card>
  )
}
