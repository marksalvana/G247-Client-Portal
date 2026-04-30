'use client'

import { useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Card } from '@/components/ui/card'
import { StatusBadge, PriorityTag } from '@/components/ui/badge'
import { ProgressBar } from '@/components/ui/progress-bar'
import { Btn } from '@/components/ui/form'
import { Avatar } from '@/components/ui/avatar'
import { formatDate } from '@/lib/utils'
import { isCompleted, isCompletedOrArchivedGroup, isRunningLate, clientFriendlyStatus, projectFeedbackBucket } from '@/lib/monday/helpers'

// Projects in Monday "Completed" / "Archived" groups are hidden from
// Active + All — they should only surface under Completed.
const FILTERS: { label: string; match: (project: any) => boolean }[] = [
  { label: 'All',         match: (p) => !isCompletedOrArchivedGroup(p.category) },
  { label: 'Active',      match: (p) => !isCompletedOrArchivedGroup(p.category) && !isCompleted(p.status ?? '') },
  { label: 'Completed',   match: (p) => isCompletedOrArchivedGroup(p.category) || isCompleted(p.status ?? '') },
]

const FEEDBACK_FILTER_LABEL: Record<string, string> = {
  quote:   'Waiting on quote approval',
  approve: 'Waiting on your approval',
  all:     'Needs your feedback',
}

export function ProjectsClient({ profile, projects }: { profile: any; projects: any[] }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const feedbackParam = searchParams.get('feedback') // 'quote' | 'approve' | 'all' | null
  const [filter, setFilter]   = useState('All')
  const [brand, setBrand]     = useState<string>('All')
  const [lateOnly, setLateOnly] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [newComment, setNewComment] = useState('')
  const [localProjects, setLocalProjects] = useState(projects)

  // Distinct brand / business-unit values, taken from each project's
  // Monday "Brands" column. The Monday cell can hold multiple brands as
  // a comma-separated string (e.g. "Betadine, Durotuss") — split them so
  // each appears as its own filter option.
  const brandOptions = Array.from(new Set(
    localProjects.flatMap(p =>
      (p.brand ?? '').split(',').map((b: string) => b.trim()).filter(Boolean)
    )
  )).sort()

  const lateCount = localProjects.filter(p => isRunningLate(p)).length

  const activeFilter = FILTERS.find(f => f.label === filter) ?? FILTERS[0]
  let filtered = localProjects.filter(p => activeFilter.match(p))
  if (feedbackParam === 'quote' || feedbackParam === 'approve') {
    filtered = filtered.filter(p => projectFeedbackBucket(p) === feedbackParam)
  } else if (feedbackParam === 'all') {
    filtered = filtered.filter(p => projectFeedbackBucket(p) !== null)
  }
  if (brand !== 'All') {
    filtered = filtered.filter(p =>
      (p.brand ?? '').split(',').map((b: string) => b.trim()).includes(brand)
    )
  }
  if (lateOnly) {
    filtered = filtered.filter(p => isRunningLate(p))
  }
  const selectedProject = selected ? localProjects.find(p => p.id === selected) : null

  const clearFeedbackFilter = () => router.push('/projects')

  const addComment = async (taskId: string) => {
    if (!newComment.trim()) return
    const body = newComment
    const supabase = createClient()
    const { data } = await supabase
      .from('task_comments')
      .insert({ task_id: taskId, user_id: profile.id, text: body })
      .select('id,text,created_at,profiles:user_id(name,avatar_initials)')
      .single()

    if (data) {
      setLocalProjects(localProjects.map(p =>
        p.id === selected ? {
          ...p,
          tasks: p.tasks.map((t: any) => t.id === taskId
            ? { ...t, task_comments: [...(t.task_comments ?? []), data] }
            : t)
        } : p
      ))
      setNewComment('')

      // Best-effort mirror to Monday.com as a subitem update.
      fetch('/api/monday/updates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: 'task', id: taskId, text: body }),
      }).catch(() => {})
    }
  }

  const isAdmin = profile.role === 'superadmin' || profile.role === 'pm'

  return (
    <div className="flex flex-col md:flex-row h-full overflow-hidden">
      {/* List — hidden on mobile when a project is open */}
      <div className={`${selected ? 'hidden md:block md:w-[420px] md:flex-none' : 'w-full flex-1 min-h-0 md:flex-none'} p-4 md:p-7 overflow-y-auto overscroll-contain md:border-r border-[#e8e6e3] transition-all`}>
        <div className="mb-6">
          <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>
            {isAdmin ? (profile.role === 'superadmin' ? 'Superadmin' : 'Project Manager') : ''}
          </div>
          <h1 className="text-2xl font-extrabold">Projects</h1>
        </div>
        <div className="flex gap-2 mb-3 flex-wrap items-center">
          {FILTERS.map(f => (
            <button key={f.label} onClick={() => setFilter(f.label)}
              className={`px-3.5 py-1.5 rounded-full border-[1.5px] text-[12.5px] font-semibold cursor-pointer transition-colors ${
                filter === f.label ? 'text-white border-[#D42020]' : 'border-[#e8e6e3] text-gray-500 hover:border-gray-300 bg-white'
              }`}
              style={filter === f.label ? { background: '#D42020' } : {}}>
              {f.label}
            </button>
          ))}
          <button onClick={() => setLateOnly(v => !v)}
            className={`px-3.5 py-1.5 rounded-full border-[1.5px] text-[12.5px] font-semibold cursor-pointer transition-colors ${
              lateOnly ? 'text-white border-[#D42020]' : 'border-[#e8e6e3] text-gray-500 hover:border-gray-300 bg-white'
            }`}
            style={lateOnly ? { background: '#D42020' } : {}}>
            ⏱ Running late{lateCount > 0 && !lateOnly ? ` · ${lateCount}` : ''}
          </button>
        </div>
        {brandOptions.length > 0 && (
          <div className="flex items-center gap-2 mb-5 flex-wrap">
            <label className="text-[11px] font-bold text-gray-400 uppercase tracking-wide">Brand / Business unit</label>
            <select value={brand} onChange={e => setBrand(e.target.value)}
              className="px-3 py-1.5 border-[1.5px] border-[#e8e6e3] rounded-lg text-[12.5px] font-semibold bg-white outline-none focus:border-[#D42020] cursor-pointer">
              <option value="All">All brands</option>
              {brandOptions.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
            {brand !== 'All' && (
              <button onClick={() => setBrand('All')} className="text-[12px] font-semibold text-gray-500 hover:text-[#D42020] cursor-pointer">
                Clear ✕
              </button>
            )}
          </div>
        )}
        {feedbackParam && FEEDBACK_FILTER_LABEL[feedbackParam] && (
          <div className="flex items-center gap-2 mb-4 px-3.5 py-2 rounded-lg border-[1.5px]" style={{ borderColor: '#D42020', background: 'rgba(212,32,32,0.05)' }}>
            <span className="text-[12.5px] font-semibold" style={{ color: '#D42020' }}>
              Filter: {FEEDBACK_FILTER_LABEL[feedbackParam]}
            </span>
            <span className="text-[12px] text-gray-400">· {filtered.length} project{filtered.length === 1 ? '' : 's'}</span>
            <button onClick={clearFeedbackFilter} className="ml-auto text-[12px] font-semibold text-gray-500 hover:text-[#D42020] cursor-pointer">
              Clear ✕
            </button>
          </div>
        )}
        {filtered.length === 0 && (
          <div className="text-center py-12 text-gray-400 text-[13.5px]">
            No projects match the current filters.
          </div>
        )}
        <div className="flex flex-col gap-2.5">
          {filtered.map(p => {
            const late = isRunningLate(p)
            const friendly = clientFriendlyStatus(p.status)
            return (
              <Card key={p.id} onClick={() => setSelected(selected === p.id ? null : p.id)}
                className={`${selected === p.id ? '!border-[#D42020] !border-[1.5px] !bg-red-50/30' : ''} ${late && selected !== p.id ? '!border-l-[3px] !border-l-[#D42020]' : ''}`}>
                <div className="flex items-start gap-2.5 mb-2.5">
                  <div className="flex-1 min-w-0">
                    <div className="text-[15px] font-bold mb-1 truncate">{p.name}</div>
                    {(p.brand || p.category) && (
                      <div className="text-[12px] font-semibold text-gray-500 mb-1.5">
                        {p.brand && <span style={{ color: '#D42020' }}>{p.brand}</span>}
                        {p.brand && p.category && <span className="text-gray-300"> · </span>}
                        {p.category}
                      </div>
                    )}
                    <div className="flex gap-2 items-center flex-wrap">
                      <StatusBadge status={friendly} />
                      <PriorityTag priority={p.priority} />
                      {late && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ background: 'rgba(212,32,32,0.12)', color: '#D42020' }}>
                          ⏱ Running late
                        </span>
                      )}
                      {p.companies && <span className="text-xs text-gray-400">· {p.companies.name}</span>}
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <div className="text-[22px] font-extrabold" style={{ color: p.progress === 100 ? '#22a861' : '#1a1a1a' }}>{p.progress}%</div>
                    <div className={`text-[11px] ${late ? 'font-semibold' : 'text-gray-400'}`} style={late ? { color: '#D42020' } : undefined}>
                      Due {formatDate(p.due_date, { day: 'numeric', month: 'short', year: 'numeric' })}
                    </div>
                  </div>
                </div>
                <ProgressBar value={p.progress} height={4} />
                <div className="flex justify-between mt-2.5 text-xs text-gray-400">
                  <span>{p.tasks?.filter((t: any) => isCompleted(t.status)).length ?? 0}/{p.tasks?.length ?? 0} tasks</span>
                  {p.profiles && <span>PM: {p.profiles.name?.split(' ')[0]}</span>}
                </div>
              </Card>
            )
          })}
        </div>
      </div>

      {/* Detail panel */}
      {selectedProject && (
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 md:p-7">
          <div className="flex justify-between items-start mb-5">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[1.1px] mb-1" style={{ color: '#D42020' }}>{selectedProject.category}</div>
              <h2 className="text-xl font-extrabold">{selectedProject.name}</h2>
              <div className="text-[13px] text-gray-400 mt-1">{selectedProject.description}</div>
            </div>
            <button onClick={() => setSelected(null)} className="text-gray-300 hover:text-gray-500 text-lg p-1 cursor-pointer">✕</button>
          </div>

          {/* Timeline */}
          <Card className="mb-4">
            <div className="text-[11px] font-bold uppercase tracking-[0.8px] text-gray-400 mb-3">Timeline</div>
            <div className="flex gap-2.5 items-center mb-2">
              <span className="text-xs text-gray-400 w-16">Start</span>
              <span className="text-[13px] font-semibold">{formatDate(selectedProject.start_date)}</span>
            </div>
            <div className="flex gap-2.5 items-center mb-3.5">
              <span className="text-xs text-gray-400 w-16">Due</span>
              <span className="text-[13px] font-semibold">{formatDate(selectedProject.due_date)}</span>
            </div>
            <ProgressBar value={selectedProject.progress} height={6} />
            <div className="text-xs text-gray-400 mt-1.5">{selectedProject.progress}% complete</div>
          </Card>

          {/* Tasks */}
          <Card className="mb-4">
            <div className="text-[11px] font-bold uppercase tracking-[0.8px] text-gray-400 mb-3.5">Tasks</div>
            {(selectedProject.tasks ?? []).map((task: any, i: number) => (
              <div key={task.id} className={`pb-3.5 mb-3.5 ${i < selectedProject.tasks.length - 1 ? 'border-b border-[#e8e6e3]' : ''}`}>
                <div className="flex items-center gap-2.5 mb-2">
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 ${
                    isCompleted(task.status) ? 'bg-[#22a861]' : 'bg-[#e8e6e3]'
                  }`}>
                    {isCompleted(task.status) && <span className="text-white text-[10px]">✓</span>}
                  </div>
                  <span className={`flex-1 text-[13.5px] font-semibold ${isCompleted(task.status) ? 'line-through text-gray-400' : ''}`}>{task.name}</span>
                  <StatusBadge status={task.status} />
                  <span className="text-[11.5px] text-gray-400">{formatDate(task.due_date, { day: 'numeric', month: 'short' })}</span>
                </div>

                {(task.task_comments ?? []).length > 0 && (
                  <div className="ml-8 mb-1.5">
                    {task.task_comments.map((c: any) => (
                      <div key={c.id} className="bg-[#f5f4f2] rounded-lg px-3 py-2 mb-1 text-[13px]">
                        <span className="font-semibold">{c.profiles?.name?.split(' ')[0]}: </span>
                        {c.text}
                        <span className="text-[11px] text-gray-400 ml-2">{formatDate(c.created_at, { day: 'numeric', month: 'short' })}</span>
                      </div>
                    ))}
                  </div>
                )}

                {!isCompleted(task.status) && (
                  <div className="ml-8 flex gap-2 mt-1.5">
                    <input value={newComment} onChange={e => setNewComment(e.target.value)}
                      placeholder="Add a comment…"
                      onKeyDown={e => e.key === 'Enter' && addComment(task.id)}
                      className="flex-1 px-2.5 py-1.5 border-[1.5px] border-[#e8e6e3] rounded-lg text-[13px] outline-none focus:border-[#D42020]" />
                    <Btn size="sm" onClick={() => addComment(task.id)}>Post</Btn>
                  </div>
                )}
              </div>
            ))}
          </Card>

          {/* Team */}
          {selectedProject.profiles && (
            <Card>
              <div className="text-[11px] font-bold uppercase tracking-[0.8px] text-gray-400 mb-3">Assigned Team</div>
              <div className="flex items-center gap-2.5">
                <Avatar initials={selectedProject.profiles.avatar_initials} size="md" color="#2563eb" />
                <div>
                  <div className="text-[13.5px] font-semibold">{selectedProject.profiles.name}</div>
                  <div className="text-xs text-gray-400">Project Manager</div>
                </div>
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  )
}
