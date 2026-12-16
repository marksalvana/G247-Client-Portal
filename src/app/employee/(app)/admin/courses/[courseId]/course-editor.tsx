'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Btn, Field, Input, Select, Textarea } from '@/components/ui/form'
import { Modal } from '@/components/ui/modal'
import { ProgressBar } from '@/components/ui/progress-bar'
import { StatusPill } from '@/components/lms/status-pill'
import { Markdown } from '@/components/lms/markdown'
import { createClient } from '@/lib/supabase/client'
import { displayStatus, errorMessage, fmtShort } from '@/lib/lms/shared'
import { parseYouTube, youTubeCanonicalUrl, youTubeEmbedSrc } from '@/lib/lms/youtube'
import { videoEmbedUrl } from '@/components/lms/lesson-media'
import type { QuestionType } from '@/lib/lms/quiz'
import type { Course, CourseAssignment, Lesson, LessonType } from '@/types'

type EditQuestion = { id?: string; question: string; question_type: QuestionType; options: string[]; correct_index: number; min_words: number | null; rubric: string; sort_order: number }
type AssignmentWithPerson = CourseAssignment & { person: { id: string; name: string; email: string } | null }

export function CourseEditor({ course, lessons, questions, assignments }: {
  course: Course; lessons: Lesson[]; questions: EditQuestion[]; assignments: AssignmentWithPerson[]
}) {
  const router = useRouter()
  const db = createClient()
  const [form, setForm] = useState({
    title: course.title, description: course.description, category: course.category,
    estimated_minutes: course.estimated_minutes, due_days: course.due_days, pass_score: course.pass_score,
    required_for_onboarding: course.required_for_onboarding, requires_acknowledgement: course.requires_acknowledgement,
    acknowledgement_text: course.acknowledgement_text ?? '', sort_order: course.sort_order,
  })
  const [lessonModal, setLessonModal] = useState<Partial<Lesson> | null>(null)
  const [questionModal, setQuestionModal] = useState<EditQuestion | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)

  const run = async (key: string, fn: () => Promise<void>, ok?: string) => {
    setBusy(key); setMsg(null)
    try { await fn(); if (ok) setMsg({ tone: 'ok', text: ok }); router.refresh() }
    catch (e) { setMsg({ tone: 'err', text: errorMessage(e) }) }
    finally { setBusy(null) }
  }
  const check = ({ error }: { error: { message: string } | null }) => { if (error) throw new Error(error.message) }

  const hasContent = lessons.length > 0 || questions.length > 0 || course.requires_acknowledgement
  const saveSettings = () => run('settings', async () => {
    if (!form.title.trim()) throw new Error('Title is required')
    check(await db.from('courses').update({
      ...form, title: form.title.trim(), acknowledgement_text: form.acknowledgement_text.trim() || null,
      estimated_minutes: Number(form.estimated_minutes) || 0, due_days: Number(form.due_days) || 0,
      pass_score: Math.min(100, Math.max(0, Number(form.pass_score) || 0)), sort_order: Number(form.sort_order) || 0,
    }).eq('id', course.id))
  }, 'Training settings saved')

  const togglePublish = () => run('publish', async () => {
    if (!course.is_published && !hasContent) throw new Error('Add at least one lesson or quiz question before publishing.')
    check(await db.from('courses').update({ is_published: !course.is_published }).eq('id', course.id))
  }, course.is_published ? 'Training unpublished — employees can no longer see it' : 'Training published')

  const moveLesson = (i: number, dir: -1 | 1) => run(`move-${i}`, async () => {
    const a = lessons[i], b = lessons[i + dir]
    if (!a || !b) return
    // normalise order to indices first so swaps are stable
    await Promise.all(lessons.map((l, idx) => db.from('lessons').update({ sort_order: idx === i ? i + dir : idx === i + dir ? i : idx }).eq('id', l.id)))
  })

  const saveLesson = (l: Partial<Lesson>) => run('lesson', async () => {
    if (!l.title?.trim()) throw new Error('Lesson title is required')
    let url = l.url?.trim() || null
    if (l.content_type === 'video') {
      const yt = parseYouTube(url)
      if (yt) url = youTubeCanonicalUrl(yt)            // store the validated video, never raw embed HTML
      else if (!url || videoEmbedUrl(url).kind === 'link') throw new Error('Paste a YouTube embed code or link (Vimeo and .mp4 links also work).')
    }
    if (l.content_type === 'link' && !/^https?:\/\//i.test(url ?? '')) throw new Error('Enter a valid http(s) URL')
    if (l.content_type === 'text') url = null
    const row = { title: l.title.trim(), content_type: l.content_type ?? 'text', body: l.body ?? '', url, estimated_minutes: Number(l.estimated_minutes) || 0 }
    if (l.id) check(await db.from('lessons').update(row).eq('id', l.id))
    else check(await db.from('lessons').insert({ ...row, course_id: course.id, sort_order: lessons.length }))
    setLessonModal(null)
  }, l.id ? 'Lesson updated' : 'Lesson added')

  const saveQuestion = (q: EditQuestion) => run('question', async () => {
    if (!q.question.trim()) throw new Error('Question text is required')
    const essay = q.question_type === 'essay'
    const options = essay ? [] : q.options.map(o => o.trim()).filter(Boolean)
    if (!essay && options.length < 2) throw new Error('Add at least two answer options')
    if (!essay && q.correct_index >= options.length) throw new Error('Pick the correct answer')
    const minWords = essay && q.min_words ? Math.max(0, Math.min(2000, Math.round(q.min_words))) : null
    const row = { question: q.question.trim(), question_type: q.question_type, options, min_words: minWords }
    let id = q.id
    if (id) check(await db.from('quiz_questions').update(row).eq('id', id))
    else {
      const { data, error } = await db.from('quiz_questions').insert({ ...row, course_id: course.id, sort_order: questions.length }).select('id').single()
      if (error) throw new Error(error.message)
      id = data.id
    }
    // Answer key / reviewer guidance — HR-only table, never sent to employees.
    check(await db.from('quiz_answer_keys').upsert({ question_id: id, correct_index: essay ? null : q.correct_index, rubric: essay ? q.rubric.trim() || null : null }, { onConflict: 'question_id' }))
    setQuestionModal(null)
  }, q.id ? 'Question updated' : 'Question added')

  const moveQuestion = (i: number, dir: -1 | 1) => run(`moveq-${i}`, async () => {
    if (!questions[i] || !questions[i + dir]) return
    await Promise.all(questions.map((q, idx) => db.from('quiz_questions').update({ sort_order: idx === i ? i + dir : idx === i + dir ? i : idx }).eq('id', q.id!)))
  })

  const completed = assignments.filter(a => a.status === 'completed').length

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <Link href="/employee/admin/courses" className="text-[12.5px] font-semibold text-gray-400 hover:text-gray-600">← Manage Trainings</Link>
      <div className="flex items-end justify-between gap-3 flex-wrap mt-2 mb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10.5px] font-bold uppercase tracking-wide px-2 py-0.5 rounded" style={course.is_published ? { background: '#dcfce7', color: '#15803d' } : { background: '#f3f4f6', color: '#6b7280' }}>
              {course.is_published ? 'Published' : 'Draft'}
            </span>
          </div>
          <h1 className="text-xl md:text-2xl font-extrabold mt-1">{course.title}</h1>
        </div>
        <div className="flex gap-2">
          {course.is_published && <Link href={`/employee/trainings/${course.id}`} className="px-5 py-2.5 text-[13.5px] font-semibold rounded-lg border-[1.5px] border-[#e8e6e3] bg-white no-underline text-gray-700">Preview</Link>}
          <Btn variant={course.is_published ? 'secondary' : 'success'} disabled={busy === 'publish'} onClick={togglePublish} data-testid="publish-toggle">
            {course.is_published ? 'Unpublish' : 'Publish'}
          </Btn>
        </div>
      </div>

      {msg && <div className="mb-4 text-[13px] rounded-lg px-3 py-2" role="status" style={msg.tone === 'ok' ? { background: '#f0fdf4', color: '#15803d' } : { background: '#fef2f2', color: '#b91c1c' }}>{msg.text}</div>}

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_380px] gap-4">
        <div className="flex flex-col gap-4 min-w-0">
          {/* Settings */}
          <Card>
            <h2 className="text-[15px] font-bold mb-4">Training settings</h2>
            <div className="flex flex-col gap-3.5">
              <Field label="Title" required><Input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></Field>
              <Field label="Description"><Textarea rows={3} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></Field>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Field label="Category"><Input value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} /></Field>
                <Field label="Length (min)"><Input type="number" min={0} value={form.estimated_minutes} onChange={e => setForm({ ...form, estimated_minutes: Number(e.target.value) })} /></Field>
                <Field label="Due within (days)"><Input type="number" min={0} value={form.due_days} onChange={e => setForm({ ...form, due_days: Number(e.target.value) })} /></Field>
                <Field label="Quiz pass mark %"><Input type="number" min={0} max={100} value={form.pass_score} onChange={e => setForm({ ...form, pass_score: Number(e.target.value) })} /></Field>
              </div>
              <label className="flex items-start gap-2.5 text-[13.5px] cursor-pointer">
                <input type="checkbox" className="mt-1 accent-[#D42020]" checked={form.required_for_onboarding} onChange={e => setForm({ ...form, required_for_onboarding: e.target.checked })} />
                <span><b>Required for onboarding</b><span className="block text-[12px] text-gray-400">Assigned automatically to every new employee when their access is granted.</span></span>
              </label>
              <label className="flex items-start gap-2.5 text-[13.5px] cursor-pointer">
                <input type="checkbox" className="mt-1 accent-[#D42020]" checked={form.requires_acknowledgement} onChange={e => setForm({ ...form, requires_acknowledgement: e.target.checked })} />
                <span><b>Requires a signed acknowledgement</b><span className="block text-[12px] text-gray-400">Employees confirm they have read and agree (e.g. policies) as the final step.</span></span>
              </label>
              {form.requires_acknowledgement && (
                <Field label="Acknowledgement text"><Textarea rows={3} value={form.acknowledgement_text} onChange={e => setForm({ ...form, acknowledgement_text: e.target.value })} placeholder="I confirm that I have read and agree to…" /></Field>
              )}
              <div className="flex justify-between items-center pt-1">
                <button className="text-[12.5px] font-semibold cursor-pointer" style={{ color: '#D42020' }} disabled={busy === 'delete'}
                  onClick={() => confirm(`Delete "${course.title}"? This also deletes all progress records for it.`) && run('delete', async () => {
                    check(await db.from('courses').delete().eq('id', course.id))
                    router.push('/employee/admin/courses')
                  })}>Delete training</button>
                <Btn onClick={saveSettings} disabled={busy === 'settings'}>{busy === 'settings' ? 'Saving…' : 'Save settings'}</Btn>
              </div>
            </div>
          </Card>

          {/* Lessons */}
          <Card>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[15px] font-bold">Lessons <span className="text-gray-400 font-semibold">{lessons.length}</span></h2>
              <Btn size="sm" onClick={() => setLessonModal({ content_type: 'text', estimated_minutes: 5, body: '' })}>+ Add lesson</Btn>
            </div>
            {lessons.length === 0 && <div className="text-[13px] text-gray-400 py-4">No lessons yet.</div>}
            {lessons.map((l, i) => (
              <div key={l.id} className="flex items-center gap-3 py-2.5 border-b border-[#f0eeed] last:border-0" data-testid="editor-lesson">
                <span className="w-6 text-[12px] font-bold text-gray-400">{i + 1}.</span>
                <div className="flex-1 min-w-0">
                  <div className="text-[13.5px] font-semibold truncate">{l.title}</div>
                  <div className="text-[11.5px] text-gray-400">{l.content_type === 'text' ? 'Reading' : l.content_type === 'video' ? (parseYouTube(l.url) ? 'YouTube video' : 'Video') : 'Resource link'} · {l.estimated_minutes} min</div>
                </div>
                <button aria-label="Move up" disabled={i === 0 || !!busy} onClick={() => moveLesson(i, -1)} className="text-gray-400 hover:text-gray-700 disabled:opacity-30 cursor-pointer px-1">↑</button>
                <button aria-label="Move down" disabled={i === lessons.length - 1 || !!busy} onClick={() => moveLesson(i, 1)} className="text-gray-400 hover:text-gray-700 disabled:opacity-30 cursor-pointer px-1">↓</button>
                <Btn size="sm" variant="secondary" onClick={() => setLessonModal(l)}>Edit</Btn>
                <Btn size="sm" variant="danger" disabled={!!busy} onClick={() => confirm(`Delete lesson "${l.title}"?`) && run(`del-${l.id}`, async () => check(await db.from('lessons').delete().eq('id', l.id)), 'Lesson deleted')}>Delete</Btn>
              </div>
            ))}
          </Card>

          {/* Quiz */}
          <Card>
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-[15px] font-bold">Quiz <span className="text-gray-400 font-semibold">{questions.length}</span></h2>
              <Btn size="sm" onClick={() => setQuestionModal({ question: '', question_type: 'multiple_choice', options: ['', '', ''], correct_index: 0, min_words: null, rubric: '', sort_order: questions.length })}>+ Add question</Btn>
            </div>
            <p className="text-[12px] text-gray-400 mb-3">Optional. Employees must score at least {course.pass_score}% after finishing the lessons (each question counts equally). Multiple-choice answers are graded automatically and never sent to employees&apos; browsers; essay answers are reviewed by HR in <b>Quiz Reviews</b>.</p>
            {questions.map((q, i) => (
              <div key={q.id} className="py-2.5 border-b border-[#f0eeed] last:border-0 flex items-start gap-3" data-testid="editor-question">
                <span className="w-6 text-[12px] font-bold text-gray-400 pt-0.5">{i + 1}.</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-px rounded" data-testid="question-type"
                      style={q.question_type === 'essay' ? { background: '#f3e8ff', color: '#7c3aed' } : { background: '#dbeafe', color: '#1d4ed8' }}>
                      {q.question_type === 'essay' ? 'Essay' : 'Multiple choice'}
                    </span>
                    <span className="text-[13.5px] font-semibold">{q.question}</span>
                  </div>
                  {q.question_type === 'essay' ? (
                    <div className="text-[12px] text-gray-500 mt-1">
                      {q.min_words ? `At least ${q.min_words} words · ` : ''}Reviewed by HR{q.rubric ? <> · <span className="italic">Guidance: {q.rubric.length > 120 ? q.rubric.slice(0, 120) + '…' : q.rubric}</span></> : ''}
                    </div>
                  ) : (
                    <div className="text-[12px] text-gray-500 mt-1 flex flex-col gap-0.5">
                      {q.options.map((o, oi) => <span key={oi} style={oi === q.correct_index ? { color: '#15803d', fontWeight: 700 } : {}}>{oi === q.correct_index ? '✓' : '○'} {o}</span>)}
                    </div>
                  )}
                </div>
                <button aria-label="Move question up" disabled={i === 0 || !!busy} onClick={() => moveQuestion(i, -1)} className="text-gray-400 hover:text-gray-700 disabled:opacity-30 cursor-pointer px-1">↑</button>
                <button aria-label="Move question down" disabled={i === questions.length - 1 || !!busy} onClick={() => moveQuestion(i, 1)} className="text-gray-400 hover:text-gray-700 disabled:opacity-30 cursor-pointer px-1">↓</button>
                <Btn size="sm" variant="secondary" onClick={() => setQuestionModal({ ...q, options: [...q.options] })}>Edit</Btn>
                <Btn size="sm" variant="danger" disabled={!!busy} onClick={() => confirm('Delete this question?') && run(`delq-${q.id}`, async () => check(await db.from('quiz_questions').delete().eq('id', q.id!)), 'Question deleted')}>Delete</Btn>
              </div>
            ))}
          </Card>
        </div>

        {/* Completion report */}
        <Card className="self-start">
          <h2 className="text-[15px] font-bold mb-1">Completion</h2>
          <div className="text-[12.5px] text-gray-500 mb-2">{completed} of {assignments.length} assigned completed</div>
          <ProgressBar value={assignments.length ? Math.round(completed / assignments.length * 100) : 0} height={6} />
          <div className="mt-4">
            {assignments.length === 0 && <div className="text-[13px] text-gray-400">Not assigned to anyone yet.</div>}
            {[...assignments].sort((a, b) => (a.person?.name ?? '').localeCompare(b.person?.name ?? '')).map(a => (
              <Link key={a.id} href={`/employee/admin/people/${a.user_id}`} className="flex items-center gap-2 py-2 border-b border-[#f0eeed] last:border-0 no-underline text-inherit hover:bg-[#faf9f8] -mx-2 px-2 rounded">
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-semibold truncate">{a.person?.name ?? 'Unknown'}</div>
                  <div className="text-[11px] text-gray-400">{a.status === 'completed' ? `Completed ${fmtShort(a.completed_at)}` : `${a.progress_percent}% · due ${fmtShort(a.due_date)}`}</div>
                </div>
                <StatusPill status={displayStatus(a)} />
              </Link>
            ))}
          </div>
        </Card>
      </div>

      {lessonModal && <LessonModal lesson={lessonModal} busy={busy === 'lesson'} onClose={() => setLessonModal(null)} onSave={saveLesson} />}
      {questionModal && <QuestionModal question={questionModal} busy={busy === 'question'} onClose={() => setQuestionModal(null)} onSave={saveQuestion} />}
    </div>
  )
}

function LessonModal({ lesson, busy, onClose, onSave }: { lesson: Partial<Lesson>; busy: boolean; onClose: () => void; onSave: (l: Partial<Lesson>) => void }) {
  const [l, setL] = useState(lesson)
  const [preview, setPreview] = useState(false)
  return (
    <Modal title={lesson.id ? 'Edit lesson' : 'Add lesson'} subtitle="Course content" onClose={onClose} width={720}>
      <div className="p-7 flex flex-col gap-3.5">
        <Field label="Title" required><Input value={l.title ?? ''} onChange={e => setL({ ...l, title: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Type">
            <Select value={l.content_type ?? 'text'} onChange={e => setL({ ...l, content_type: e.target.value as LessonType })}>
              <option value="text">Reading (text)</option><option value="video">Video (YouTube)</option><option value="link">Resource link</option>
            </Select>
          </Field>
          <Field label="Length (min)"><Input type="number" min={0} value={l.estimated_minutes ?? 5} onChange={e => setL({ ...l, estimated_minutes: Number(e.target.value) })} /></Field>
        </div>
        {l.content_type === 'video' && <VideoInput value={l.url ?? ''} onChange={url => setL({ ...l, url })} />}
        {l.content_type === 'link' && (
          <Field label="Resource URL" required>
            <Input value={l.url ?? ''} onChange={e => setL({ ...l, url: e.target.value })} placeholder="https://…" />
          </Field>
        )}
        <Field label={l.content_type === 'text' ? 'Content' : 'Notes (optional)'}>
          <div className="flex gap-3 mb-1.5 text-[12px] font-semibold">
            <button type="button" onClick={() => setPreview(false)} style={{ color: preview ? '#9ca3af' : '#D42020' }} className="cursor-pointer">Write</button>
            <button type="button" onClick={() => setPreview(true)} style={{ color: preview ? '#D42020' : '#9ca3af' }} className="cursor-pointer">Preview</button>
            <span className="text-gray-400 font-normal ml-auto"># heading · - bullet · **bold** · [link](https://…)</span>
          </div>
          {preview
            ? <div className="border-[1.5px] border-[#e8e6e3] rounded-lg p-4 min-h-[220px]"><Markdown source={l.body ?? ''} /></div>
            : <Textarea rows={11} value={l.body ?? ''} onChange={e => setL({ ...l, body: e.target.value })} className="font-mono !text-[12.5px]" />}
        </Field>
        <div className="flex justify-end gap-2.5 pt-1">
          <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
          <Btn onClick={() => onSave(l)} disabled={busy}>{busy ? 'Saving…' : 'Save lesson'}</Btn>
        </div>
      </div>
    </Modal>
  )
}

function VideoInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const yt = parseYouTube(value)
  const other = !yt && value.trim() ? videoEmbedUrl(value.trim()) : null
  return (
    <Field label="YouTube embed code or link" required>
      <Textarea rows={3} value={value} onChange={e => onChange(e.target.value)} aria-label="YouTube embed code or link" className="font-mono !text-[12px]"
        placeholder={'<iframe width="560" height="315" src="https://www.youtube.com/embed/…" …></iframe>\n— or a link like https://youtu.be/…'} />
      <div className="text-[11.5px] text-gray-400 mt-1">On YouTube: <b>Share → Embed</b>, then copy the code. Links to youtube.com / youtu.be (incl. start times) also work.</div>
      {yt && (
        <div className="mt-3" data-testid="video-detected">
          <div className="text-[12px] font-semibold mb-1.5" style={{ color: '#15803d' }}>✓ YouTube video detected · ID {yt.id}{yt.start ? ` · starts at ${yt.start}s` : ''}</div>
          <div className="relative w-full max-w-md rounded-lg overflow-hidden bg-black" style={{ paddingTop: 'min(56.25%, 252px)' }}>
            <iframe src={youTubeEmbedSrc(yt)} title="Preview" className="absolute inset-0 w-full h-full" referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture" allowFullScreen />
          </div>
        </div>
      )}
      {other && other.kind !== 'link' && <div className="text-[12px] font-semibold mt-2" style={{ color: '#15803d' }}>✓ {other.provider === 'vimeo' ? 'Vimeo video' : 'Video file'} detected</div>}
      {value.trim() && !yt && (!other || other.kind === 'link') && (
        <div className="text-[12px] font-semibold mt-2 text-red-600" data-testid="video-invalid">Not a recognised YouTube embed code or link.</div>
      )}
    </Field>
  )
}

function QuestionModal({ question, busy, onClose, onSave }: { question: EditQuestion; busy: boolean; onClose: () => void; onSave: (q: EditQuestion) => void }) {
  const [q, setQ] = useState(question)
  const essay = q.question_type === 'essay'
  return (
    <Modal title={question.id ? 'Edit question' : 'Add question'} subtitle="Quiz" onClose={onClose}>
      <div className="p-7 flex flex-col gap-3.5">
        <div>
          <div className="text-[11.5px] font-bold text-gray-500 mb-1.5 uppercase tracking-[0.8px]">Question type</div>
          <div className="flex rounded-lg border-[1.5px] border-[#e8e6e3] overflow-hidden text-[13px] font-semibold w-fit">
            {([['multiple_choice', 'Multiple choice'], ['essay', 'Essay']] as const).map(([t, label]) => (
              <button key={t} type="button" onClick={() => setQ({ ...q, question_type: t, options: t === 'multiple_choice' && q.options.length < 2 ? ['', '', ''] : q.options })}
                className="px-4 py-2 cursor-pointer" data-testid={`qtype-${t}`}
                style={q.question_type === t ? { background: '#1a1a1a', color: 'white' } : {}}>{label}</button>
            ))}
          </div>
        </div>
        <Field label="Question" required><Textarea rows={essay ? 3 : 2} value={q.question} onChange={e => setQ({ ...q, question: e.target.value })} aria-label="Question text" /></Field>
        {essay ? (
          <>
            <Field label="Minimum words (optional)">
              <Input type="number" min={0} max={2000} value={q.min_words ?? ''} onChange={e => setQ({ ...q, min_words: e.target.value ? Number(e.target.value) : null })} aria-label="Minimum words" className="!w-32" />
            </Field>
            <Field label="Guidance for reviewers (HR only)">
              <Textarea rows={3} value={q.rubric} onChange={e => setQ({ ...q, rubric: e.target.value })} aria-label="Reviewer guidance"
                placeholder="What a good answer should cover — shown to HR when reviewing, never to employees." />
            </Field>
            <p className="text-[12px] text-gray-400 -mt-1">Essay answers are reviewed in <b>Quiz Reviews</b>; the training completes once the quiz is passed.</p>
          </>
        ) : (
          <div>
            <div className="text-[11.5px] font-bold text-gray-500 mb-1.5 uppercase tracking-[0.8px]">Answers — select the correct one</div>
            <div className="flex flex-col gap-2">
              {q.options.map((o, i) => (
                <div key={i} className="flex items-center gap-2.5">
                  <input type="radio" name="correct" checked={q.correct_index === i} onChange={() => setQ({ ...q, correct_index: i })} className="accent-[#22a861]" aria-label={`Option ${i + 1} is correct`} />
                  <Input value={o} onChange={e => setQ({ ...q, options: q.options.map((x, j) => j === i ? e.target.value : x) })} placeholder={`Option ${i + 1}`} />
                  <button type="button" disabled={q.options.length <= 2} className="text-gray-400 hover:text-red-600 disabled:opacity-30 cursor-pointer px-1" aria-label="Remove option"
                    onClick={() => setQ({ ...q, options: q.options.filter((_, j) => j !== i), correct_index: q.correct_index === i ? 0 : q.correct_index > i ? q.correct_index - 1 : q.correct_index })}>✕</button>
                </div>
              ))}
            </div>
            {q.options.length < 6 && <button type="button" className="text-[12.5px] font-semibold mt-2 cursor-pointer" style={{ color: '#D42020' }} onClick={() => setQ({ ...q, options: [...q.options, ''] })}>+ Add option</button>}
          </div>
        )}
        <div className="flex justify-end gap-2.5 pt-1">
          <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
          <Btn onClick={() => onSave(q)} disabled={busy}>{busy ? 'Saving…' : 'Save question'}</Btn>
        </div>
      </div>
    </Modal>
  )
}
