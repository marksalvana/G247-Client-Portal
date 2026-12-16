'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Btn, Textarea } from '@/components/ui/form'
import { ProgressBar } from '@/components/ui/progress-bar'
import { StatusPill } from '@/components/lms/status-pill'
import { Markdown } from '@/components/lms/markdown'
import { LessonVideo } from '@/components/lms/lesson-media'
import { isHttpUrl } from '@/lib/lms/youtube'
import { wordCount, type EssayGrade, type QuestionType } from '@/lib/lms/quiz'
import { displayStatus, dueLabel, errorMessage, fmtShort, isOverdue, minutesLabel } from '@/lib/lms/shared'
import type { Course, CourseAssignment, Lesson } from '@/types'

type Question = { id: string; question: string; options: string[]; sort_order: number; question_type: QuestionType; min_words: number | null }
export type Attempt = {
  id: string; score: number | null; passed: boolean; status: 'graded' | 'pending_review'; created_at: string; reviewed_at: string | null
  answers: Record<string, number | string>; mc_results: Record<string, boolean>; essay_grades: Record<string, EssayGrade>
  feedback: string | null; mc_correct: number | null; question_count: number | null
}
type Step = { kind: 'lesson'; lesson: Lesson } | { kind: 'quiz' } | { kind: 'ack' }
type QuizResult = { attempt: Attempt; status: 'graded' | 'pending_review'; score: number | null; passed: boolean; assignment?: CourseAssignment }

async function post(url: string, body?: unknown) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json?.error ?? `Request failed (${res.status})`)
  return json
}

export function CoursePlayer({ course, lessons, questions, initialAssignment, initialCompleted, attempts }: {
  course: Course
  lessons: Lesson[]
  questions: Question[]
  initialAssignment: CourseAssignment | null
  initialCompleted: string[]
  attempts: Attempt[]
}) {
  const router = useRouter()
  const [assignment, setAssignment] = useState(initialAssignment)
  const [completed, setCompleted] = useState(() => new Set(initialCompleted))
  const [quizPassed, setQuizPassed] = useState(attempts.some(a => a.passed))
  const [attemptList, setAttemptList] = useState(attempts)
  const scored = attemptList.filter(a => a.score != null).map(a => a.score as number)
  const bestScore = scored.length ? Math.max(...scored) : null
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const steps: Step[] = useMemo(() => [
    ...lessons.map(lesson => ({ kind: 'lesson' as const, lesson })),
    ...(questions.length ? [{ kind: 'quiz' as const }] : []),
    ...(course.requires_acknowledgement ? [{ kind: 'ack' as const }] : []),
  ], [lessons, questions.length, course.requires_acknowledgement])

  const lessonsDone = lessons.every(l => completed.has(l.id))
  const stepDone = (s: Step) => s.kind === 'lesson' ? completed.has(s.lesson.id) : s.kind === 'quiz' ? quizPassed : !!assignment?.acknowledged_at
  const stepLocked = (s: Step) => s.kind === 'quiz' ? !lessonsDone : s.kind === 'ack' ? !lessonsDone || (questions.length > 0 && !quizPassed) : false
  const firstOpen = Math.max(0, steps.findIndex(s => !stepDone(s)))
  const [current, setCurrent] = useState(firstOpen)
  const step = steps[current]
  const isComplete = assignment?.status === 'completed'

  // Opening an assigned course marks it as started.
  useEffect(() => {
    if (assignment && !assignment.started_at) {
      post(`/api/lms/courses/${course.id}/start`).then(r => setAssignment(r.assignment)).catch(() => {})
    }
  }, [assignment, course.id])

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(null)
    try { await fn() } catch (e) { setError(errorMessage(e)) } finally { setBusy(false) }
  }

  const enroll = () => run(async () => {
    const r = await post(`/api/lms/courses/${course.id}/start`)
    setAssignment(r.assignment)
    router.refresh()
  })

  const completeLesson = (lesson: Lesson) => run(async () => {
    const r = await post(`/api/lms/lessons/${lesson.id}/complete`)
    setCompleted(prev => new Set(prev).add(lesson.id))
    setAssignment(r.assignment)
    if (current < steps.length - 1) setCurrent(current + 1)
  })

  // ── Not enrolled (optional course) ───────────────────────────────────────
  if (!assignment) {
    return (
      <div className="p-4 md:p-9 overflow-y-auto h-full">
        <Link href="/employee/trainings?tab=catalog" className="text-[12.5px] font-semibold text-gray-400 hover:text-gray-600">← Optional courses</Link>
        <Card className="mt-3 max-w-3xl">
          <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>{course.category}</div>
          <h1 className="text-xl md:text-2xl font-extrabold mb-2">{course.title}</h1>
          <p className="text-[14px] text-gray-600 mb-4">{course.description}</p>
          <div className="text-[12.5px] text-gray-400 mb-4">{minutesLabel(course.estimated_minutes)} · {lessons.length} lesson{lessons.length === 1 ? '' : 's'}{questions.length ? ' · quiz' : ''}</div>
          <ol className="list-decimal pl-5 text-[13.5px] text-gray-600 mb-5 flex flex-col gap-1">{lessons.map(l => <li key={l.id}>{l.title}</li>)}</ol>
          {error && <div className="text-[13px] text-red-600 mb-3">{error}</div>}
          <Btn onClick={enroll} disabled={busy}>{busy ? 'Enrolling…' : 'Enrol & start course'}</Btn>
        </Card>
      </div>
    )
  }

  const status = displayStatus(assignment)

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="px-4 md:px-9 pt-4 md:pt-7 pb-4 flex-none border-b border-[#e8e6e3] bg-white">
        <Link href="/employee/trainings" className="text-[12.5px] font-semibold text-gray-400 hover:text-gray-600">← My Trainings</Link>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mt-2">
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-[1.2px]" style={{ color: '#D42020' }}>
              {course.category}{course.required_for_onboarding ? ' · Required for onboarding' : ''}
            </div>
            <h1 className="text-xl md:text-2xl font-extrabold">{course.title}</h1>
          </div>
          <div className="flex items-center gap-4 md:w-[380px]">
            <div className="flex-1">
              <div className="flex justify-between text-[11.5px] text-gray-400 mb-1">
                <span style={{ color: isOverdue(assignment) ? '#b91c1c' : undefined }}>{dueLabel(assignment)}</span>
                <span className="font-bold text-gray-700" data-testid="course-progress">{assignment.progress_percent}%</span>
              </div>
              <ProgressBar value={assignment.progress_percent} height={6} />
            </div>
            <StatusPill status={status} />
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        {/* Steps */}
        <nav className="md:w-72 flex-none border-b md:border-b-0 md:border-r border-[#e8e6e3] bg-[#faf9f8] overflow-y-auto p-3 max-h-48 md:max-h-none">
          {steps.map((s, i) => {
            const done = stepDone(s), locked = stepLocked(s), active = i === current
            const label = s.kind === 'lesson' ? s.lesson.title : s.kind === 'quiz' ? 'Knowledge check' : 'Acknowledgement'
            const meta = s.kind === 'lesson' ? `${s.lesson.content_type === 'video' ? 'Video' : s.lesson.content_type === 'link' ? 'Resource' : 'Reading'} · ${minutesLabel(s.lesson.estimated_minutes)}` : s.kind === 'quiz' ? `${questions.length} questions · pass ${course.pass_score}%` : 'Sign-off'
            return (
              <button key={i} onClick={() => !locked && setCurrent(i)} disabled={locked} data-testid="course-step"
                className="w-full text-left flex items-start gap-2.5 px-3 py-2.5 rounded-lg mb-0.5 transition-colors disabled:cursor-not-allowed"
                style={active ? { background: 'white', boxShadow: '0 1px 3px rgba(0,0,0,.06)' } : {}}>
                <span className="mt-0.5 w-5 h-5 rounded-full flex items-center justify-center text-[10.5px] font-bold flex-shrink-0"
                  style={done ? { background: '#22a861', color: 'white' } : locked ? { background: '#e5e7eb', color: '#9ca3af' } : { border: '1.5px solid #D42020', color: '#D42020' }}>
                  {done ? '✓' : locked ? '🔒' : i + 1}
                </span>
                <span className="min-w-0">
                  <span className={`block text-[13px] leading-snug ${active ? 'font-bold' : 'font-medium'} ${locked ? 'text-gray-400' : ''}`}>{label}</span>
                  <span className="block text-[11px] text-gray-400">{meta}</span>
                </span>
              </button>
            )
          })}
        </nav>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 md:p-8">
          <div className="max-w-3xl">
            {isComplete && (
              <div className="mb-5 rounded-xl px-4 py-3 border flex items-center justify-between gap-3 flex-wrap" style={{ background: '#f0fdf4', borderColor: '#bbf7d0' }} data-testid="course-complete">
                <div className="text-[13.5px] font-semibold" style={{ color: '#15803d' }}>
                  🎉 Course completed {assignment.completed_at ? `on ${fmtShort(assignment.completed_at)}` : ''}{bestScore != null ? ` · Quiz score ${bestScore}%` : ''}
                </div>
                <Link href="/employee/trainings" className="text-[12.5px] font-bold" style={{ color: '#15803d' }}>Back to My Trainings →</Link>
              </div>
            )}
            {error && <div className="mb-4 text-[13px] text-red-600 bg-red-50 rounded-lg px-3 py-2" role="alert">{error}</div>}

            {!step && <Card><div className="text-gray-500 text-[14px]">This course has no content yet.</div></Card>}

            {step?.kind === 'lesson' && (
              <LessonView lesson={step.lesson} done={completed.has(step.lesson.id)} busy={busy}
                onComplete={() => completeLesson(step.lesson)}
                onNext={current < steps.length - 1 && !stepLocked(steps[current + 1]) ? () => setCurrent(current + 1) : undefined} />
            )}
            {step?.kind === 'quiz' && (
              <QuizView courseId={course.id} questions={questions} passScore={course.pass_score} passed={quizPassed}
                latest={attemptList[0] ?? null}
                onSubmitted={r => {
                  setAssignment(r.assignment ?? assignment)
                  setAttemptList(list => [r.attempt, ...list])
                  if (r.passed) setQuizPassed(true)
                }}
                onNext={current < steps.length - 1 ? () => setCurrent(current + 1) : undefined} />
            )}
            {step?.kind === 'ack' && (
              <AckView text={course.acknowledgement_text} acknowledgedAt={assignment.acknowledged_at} busy={busy}
                onSign={() => run(async () => { const r = await post(`/api/lms/courses/${course.id}/acknowledge`); setAssignment(r.assignment) })} />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function LessonView({ lesson, done, busy, onComplete, onNext }: {
  lesson: Lesson; done: boolean; busy: boolean; onComplete: () => void; onNext?: () => void
}) {
  return (
    <Card className="!p-6 md:!p-8">
      <div className="text-[11px] font-bold uppercase tracking-[1px] text-gray-400 mb-1">
        {lesson.content_type === 'video' ? 'Video' : lesson.content_type === 'link' ? 'Resource' : 'Reading'} · {minutesLabel(lesson.estimated_minutes)}
      </div>
      <h2 className="text-[20px] font-extrabold mb-5">{lesson.title}</h2>
      {lesson.content_type === 'video' && lesson.url && <div className="mb-5"><LessonVideo url={lesson.url} title={lesson.title} /></div>}
      {lesson.content_type === 'link' && isHttpUrl(lesson.url) && (
        <a href={lesson.url ?? undefined} target="_blank" rel="noopener noreferrer"
          className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-[#e8e6e3] px-4 py-3 hover:border-gray-300 no-underline text-inherit">
          <span className="min-w-0"><span className="block text-[13.5px] font-bold">Open resource</span><span className="block text-[12px] text-gray-400 truncate">{lesson.url}</span></span>
          <span style={{ color: '#D42020' }}>↗</span>
        </a>
      )}
      {lesson.body && <Markdown source={lesson.body} />}
      <div className="flex items-center justify-end gap-2.5 mt-7 pt-5 border-t border-[#e8e6e3]">
        {done ? (
          <>
            <span className="text-[13px] font-semibold mr-auto" style={{ color: '#15803d' }}>✓ Lesson completed</span>
            {onNext && <Btn onClick={onNext}>Next →</Btn>}
          </>
        ) : (
          <Btn onClick={onComplete} disabled={busy}>{busy ? 'Saving…' : 'Mark as complete & continue'}</Btn>
        )}
      </div>
    </Card>
  )
}

function QuizView({ courseId, questions, passScore, passed, latest, onSubmitted, onNext }: {
  courseId: string; questions: Question[]; passScore: number; passed: boolean; latest: Attempt | null
  onSubmitted: (r: QuizResult) => void; onNext?: () => void
}) {
  const [answers, setAnswers] = useState<Record<string, number | string>>({})
  const [retaking, setRetaking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const hasEssay = questions.some(q => q.question_type === 'essay')
  const shortEssay = (q: Question) => q.question_type === 'essay' && !!q.min_words && wordCount(String(answers[q.id] ?? '')) < q.min_words
  const complete = questions.every(q => q.question_type === 'essay' ? String(answers[q.id] ?? '').trim() && !shortEssay(q) : answers[q.id] !== undefined)
  // Show the latest attempt (pending or graded) unless the employee chose to retake.
  const showing = latest && !retaking ? latest : null
  const canRetake = !!showing && showing.status === 'graded' && !(hasEssay && showing.passed)

  const submit = async () => {
    setBusy(true); setError(null)
    try {
      const r = await post(`/api/lms/courses/${courseId}/quiz`, { answers })
      onSubmitted(r); setRetaking(false); setAnswers({})
    } catch (e) { setError(errorMessage(e)) } finally { setBusy(false) }
  }

  return (
    <Card className="!p-6 md:!p-8">
      <div className="text-[11px] font-bold uppercase tracking-[1px] text-gray-400 mb-1">Knowledge check · pass mark {passScore}%{hasEssay ? ' · includes essay questions' : ''}</div>
      <h2 className="text-[20px] font-extrabold mb-1">Test your understanding</h2>
      <p className="text-[13px] text-gray-500 mb-6">
        {showing ? `Submitted ${fmtShort(showing.created_at)}.` : passed ? 'You have already passed this quiz — you can retake it for practice.' : 'Answer every question, then submit.'}
        {!showing && hasEssay ? ' Essay answers are reviewed by HR before your result is final.' : ''}
      </p>

      {showing?.status === 'pending_review' && (
        <div className="mb-6 rounded-xl px-4 py-3 border" data-testid="quiz-result" style={{ background: '#fffbeb', borderColor: '#fde68a', color: '#92400e' }}>
          <div className="text-[15px] font-extrabold">Submitted — awaiting review</div>
          <div className="text-[12.5px] mt-0.5">HR will review your essay answers. Multiple choice: {showing.mc_correct ?? 0} of {questions.filter(q => q.question_type !== 'essay').length} correct.</div>
        </div>
      )}
      {showing?.status === 'graded' && (
        <div className="mb-6 rounded-xl px-4 py-3 border" data-testid="quiz-result"
          style={showing.passed ? { background: '#f0fdf4', borderColor: '#bbf7d0', color: '#15803d' } : { background: '#fef2f2', borderColor: '#fecaca', color: '#b91c1c' }}>
          <div className="text-[15px] font-extrabold">{showing.passed ? 'Passed' : 'Not passed yet'} — {showing.score}%</div>
          <div className="text-[12.5px] mt-0.5">{showing.passed ? 'Nice work.' : `You need ${passScore}% to pass. Review the feedback below and try again.`}</div>
          {showing.feedback && <div className="text-[12.5px] mt-2 text-gray-700" data-testid="reviewer-feedback"><b>Reviewer:</b> {showing.feedback}</div>}
        </div>
      )}

      <div className="flex flex-col gap-6">
        {questions.map((q, qi) => {
          const mcResult = showing && q.question_type !== 'essay' ? showing.mc_results?.[q.id] : undefined
          const grade = showing && q.question_type === 'essay' ? showing.essay_grades?.[q.id] : undefined
          const value = showing ? showing.answers?.[q.id] : answers[q.id]
          return (
            <fieldset key={q.id} data-testid="quiz-question">
              <legend className="text-[14px] font-bold mb-2.5 flex items-start gap-2 w-full">
                <span className="text-gray-400">{qi + 1}.</span><span className="flex-1">{q.question}</span>
                {mcResult !== undefined && <span className="text-[12px] font-bold" style={{ color: mcResult ? '#15803d' : '#b91c1c' }}>{mcResult ? '✓ Correct' : '✗ Incorrect'}</span>}
                {q.question_type === 'essay' && showing && (
                  <span className="text-[12px] font-bold" data-testid="essay-status" style={{ color: grade ? (grade.accepted ? '#15803d' : '#b91c1c') : '#b45309' }}>
                    {grade ? (grade.accepted ? '✓ Accepted' : '✗ Needs revision') : '⏳ Awaiting review'}
                  </span>
                )}
              </legend>
              {q.question_type === 'essay' ? (
                showing ? (
                  <>
                    <div className="rounded-lg border-[1.5px] border-[#e8e6e3] bg-[#faf9f8] px-3.5 py-2.5 text-[13.5px] whitespace-pre-wrap">{String(value ?? '')}</div>
                    {grade?.feedback && <div className="mt-2 text-[12.5px] rounded-lg px-3 py-2" style={{ background: grade.accepted ? '#f0fdf4' : '#fef2f2', color: grade.accepted ? '#15803d' : '#b91c1c' }} data-testid="essay-feedback">Feedback: {grade.feedback}</div>}
                  </>
                ) : (
                  <>
                    <Textarea rows={6} value={String(answers[q.id] ?? '')} disabled={busy} aria-label={`Answer to question ${qi + 1}`}
                      onChange={e => setAnswers({ ...answers, [q.id]: e.target.value })} placeholder="Write your answer…" />
                    <div className="text-[11.5px] mt-1" style={{ color: shortEssay(q) ? '#b45309' : '#9ca3af' }}>
                      {wordCount(String(answers[q.id] ?? ''))} words{q.min_words ? ` · at least ${q.min_words} required` : ''}
                    </div>
                  </>
                )
              ) : (
                <div className="flex flex-col gap-2">
                  {q.options.map((opt, oi) => {
                    const selected = value === oi
                    return (
                      <label key={oi} className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg border-[1.5px] cursor-pointer text-[13.5px] transition-colors"
                        style={{ borderColor: selected ? '#D42020' : '#e8e6e3', background: selected ? 'rgba(212,32,32,0.04)' : 'white' }}>
                        <input type="radio" name={q.id} checked={selected} disabled={busy || !!showing}
                          onChange={() => setAnswers({ ...answers, [q.id]: oi })} className="accent-[#D42020]" />
                        {opt}
                      </label>
                    )
                  })}
                </div>
              )}
            </fieldset>
          )
        })}
      </div>

      {error && <div className="mt-4 text-[13px] text-red-600" role="alert">{error}</div>}
      <div className="flex justify-end gap-2.5 mt-7 pt-5 border-t border-[#e8e6e3]">
        {showing ? (
          <>
            {canRetake && <Btn variant="secondary" onClick={() => { setRetaking(true); setAnswers({}) }}>Retake quiz</Btn>}
            {showing.passed && onNext && <Btn onClick={onNext}>Next →</Btn>}
          </>
        ) : (
          <>
            {retaking && <Btn variant="secondary" onClick={() => setRetaking(false)}>Back to results</Btn>}
            <Btn onClick={submit} disabled={!complete || busy}>{busy ? 'Submitting…' : hasEssay ? 'Submit for review' : 'Submit answers'}</Btn>
          </>
        )}
      </div>
    </Card>
  )
}

function AckView({ text, acknowledgedAt, busy, onSign }: { text: string | null; acknowledgedAt: string | null; busy: boolean; onSign: () => void }) {
  const [agree, setAgree] = useState(false)
  return (
    <Card className="!p-6 md:!p-8">
      <div className="text-[11px] font-bold uppercase tracking-[1px] text-gray-400 mb-1">Sign-off</div>
      <h2 className="text-[20px] font-extrabold mb-4">Acknowledgement</h2>
      <div className="rounded-xl bg-[#faf9f8] border border-[#e8e6e3] px-5 py-4 text-[14px] leading-relaxed mb-5">
        {text || 'I confirm that I have read and understood this training.'}
      </div>
      {acknowledgedAt ? (
        <div className="text-[13.5px] font-semibold" style={{ color: '#15803d' }} data-testid="ack-done">✓ Signed on {fmtShort(acknowledgedAt)}</div>
      ) : (
        <>
          <label className="flex items-center gap-3 text-[13.5px] mb-5 cursor-pointer">
            <input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} className="w-4 h-4 accent-[#D42020]" />
            I have read, understood and agree to the above.
          </label>
          <Btn onClick={onSign} disabled={!agree || busy}>{busy ? 'Signing…' : 'Sign acknowledgement'}</Btn>
        </>
      )}
    </Card>
  )
}
