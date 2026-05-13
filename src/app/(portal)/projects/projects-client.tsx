'use client'

import { useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { StatusBadge } from '@/components/ui/badge'
import { ProgressBar } from '@/components/ui/progress-bar'
import { formatDate } from '@/lib/utils'
import {
  isCompleted,
  isCompletedOrArchivedGroup,
  isRunningLate,
  projectFeedbackBucket,
} from '@/lib/monday/helpers'
import { ProjectExpand } from './project-expand'

const FILTERS: { label: string; match: (project: any) => boolean }[] = [
  { label: 'All',         match: (p) => !isCompletedOrArchivedGroup(p.category) },
  { label: 'Active',      match: (p) => !isCompletedOrArchivedGroup(p.category) && !isCompleted(p.status ?? '') },
  { label: 'Completed',   match: (p) =>  isCompletedOrArchivedGroup(p.category) ||  isCompleted(p.status ?? '') },
]

const FEEDBACK_FILTER_LABEL: Record<string, string> = {
  quote:   'Waiting on quote approval',
  approve: 'Waiting on your approval',
  all:     'Needs your feedback',
}

// Postgres `numeric` columns are returned by PostgREST/Supabase as strings —
// a `Number.isFinite(n)` guard on the raw value would always fail. Coerce first.
function formatNumber(n: number | string | null | undefined) {
  if (n === null || n === undefined) return null
  const num = typeof n === 'number' ? n : Number(String(n).trim())
  if (!Number.isFinite(num)) return null
  return num.toLocaleString(undefined, { maximumFractionDigits: 2 })
}

export function ProjectsClient({ profile, projects }: { profile: any; projects: any[] }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const feedbackParam = searchParams.get('feedback')
  const [filter, setFilter]   = useState('All')
  const [brand, setBrand]     = useState<string>('All')
  const [lateOnly, setLateOnly] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [localProjects] = useState(projects)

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

  const isAdmin = profile.role === 'superadmin' || profile.role === 'pm'

  return (
    <div className="flex flex-col md:flex-row h-full overflow-hidden">
      {/* List */}
      <div className={`${selected ? 'hidden md:block md:w-[460px] md:flex-none' : 'w-full flex-1 min-h-0 md:flex-none'} p-4 md:p-7 overflow-y-auto overscroll-contain md:border-r border-[#e8e6e3] transition-all`}>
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
          {filtered.map(p => <ProjectCard key={p.id} project={p} selected={selected === p.id} onClick={() => setSelected(selected === p.id ? null : p.id)} />)}
        </div>
      </div>

      {/* Detail panel */}
      {selectedProject && (
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 md:p-7">
          <ProjectExpand project={selectedProject} onClose={() => setSelected(null)} />
        </div>
      )}
    </div>
  )
}

function ProjectCard({ project, selected, onClick }: { project: any; selected: boolean; onClick: () => void }) {
  const late = isRunningLate(project)
  const tasks = (project.tasks ?? []).filter((t: any) => t?.monday_state === 'active' || !t?.monday_state)
  const total = tasks.length
  const done  = tasks.filter((t: any) => isCompleted(t.status ?? '')).length

  // F/C to end of month A = sum-of-cycles forecast (Monday "F/C to end of month Ni").
  // ACT MTD = actual hours used this month (Monday "ACT MTD NUi") — matches the
  // Monday iNova Retainer Dashboard's "Actual MTD" widget for this project.
  const fcA      = formatNumber(project.fc_end_month_a)
  const actMtd   = formatNumber(project.act_mtd_hrs)

  return (
    <Card
      onClick={onClick}
      className={`${selected ? '!border-[#D42020] !border-[1.5px] !bg-red-50/30' : ''} ${late && !selected ? '!border-l-[3px] !border-l-[#D42020]' : ''}`}
    >
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-bold leading-snug break-words">{project.name}</div>
          {project.brand && (
            <div className="text-[12px] font-semibold text-gray-500 mt-1">{project.brand}</div>
          )}
        </div>
        {(project.stage || project.status) && (
          <div className="flex-shrink-0">
            <StatusBadge status={project.stage ?? project.status} />
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-3 text-[13px]">
        <CardField label="F/C to end of month A" value={fcA} />
        <CardField label="P. Kick-Off" value={project.p_kick_off ? formatDate(project.p_kick_off, { day: 'numeric', month: 'short', year: 'numeric' }) : null} />
        <CardField label="ACT MTD" value={actMtd} />
      </div>

      <div className="mt-4 pt-3 border-t border-[#e8e6e3] flex items-center justify-between text-xs text-gray-400">
        <span>{done} / {total} tasks complete</span>
        {late && (
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ background: 'rgba(212,32,32,0.12)', color: '#D42020' }}>
            ⏱ Running late
          </span>
        )}
      </div>
    </Card>
  )
}

function CardField({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <div className="text-[11px] font-bold text-gray-400 uppercase tracking-wide mb-1 leading-tight">{label}</div>
      <div className={`text-[13px] font-semibold ${value ? 'text-gray-700' : 'text-gray-300'}`}>
        {value ?? '—'}
      </div>
    </div>
  )
}
