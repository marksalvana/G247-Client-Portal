'use client'

import { useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { StatusBadge } from '@/components/ui/badge'
import { formatDate } from '@/lib/utils'
import {
  isCompleted,
  isRunningLate,
  projectFeedbackBucket,
} from '@/lib/monday/helpers'
import { ProjectExpand } from './project-expand'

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

// Pull a sorted, deduplicated list of values for a project field — used to
// populate the dropdown options. Comma-separated values (e.g. brands) are
// exploded so each individual value gets its own option.
function uniqueValues(projects: any[], field: string, opts: { split?: boolean } = {}) {
  const set = new Set<string>()
  for (const p of projects) {
    const raw = p?.[field]
    if (raw == null || raw === '') continue
    if (opts.split) {
      for (const v of String(raw).split(',')) {
        const t = v.trim()
        if (t) set.add(t)
      }
    } else {
      set.add(String(raw).trim())
    }
  }
  return Array.from(set).sort()
}

export function ProjectsClient({ profile, projects }: { profile: any; projects: any[] }) {
  const router       = useRouter()
  const searchParams = useSearchParams()
  const feedbackParam = searchParams.get('feedback')

  const [projectTemplate, setProjectTemplate] = useState('All')
  const [brand,           setBrand]           = useState('All')
  const [businessUnit,    setBusinessUnit]    = useState('All')
  const [stage,           setStage]           = useState('All')
  const [search,          setSearch]          = useState('')
  const [lateOnly,        setLateOnly]        = useState(false)
  const [selected,        setSelected]        = useState<string | null>(null)

  const templateOptions = useMemo(() => uniqueValues(projects, 'project_template'),         [projects])
  const brandOptions    = useMemo(() => uniqueValues(projects, 'brand',         { split: true }), [projects])
  const buOptions       = useMemo(() => uniqueValues(projects, 'business_unit'),            [projects])
  // Stage = Monday group title (stored on projects.category).
  const stageOptions    = useMemo(() => uniqueValues(projects, 'category'),                 [projects])

  const lateCount = useMemo(() => projects.filter(p => isRunningLate(p)).length, [projects])
  const isAdmin   = profile.role === 'superadmin' || profile.role === 'pm'

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return projects.filter(p => {
      if (projectTemplate !== 'All' && (p.project_template ?? '') !== projectTemplate) return false
      if (businessUnit    !== 'All' && (p.business_unit ?? '')    !== businessUnit)    return false
      if (stage           !== 'All' && (p.category ?? '')         !== stage)           return false
      if (brand !== 'All') {
        const brands = (p.brand ?? '').split(',').map((b: string) => b.trim())
        if (!brands.includes(brand)) return false
      }
      if (feedbackParam === 'quote' || feedbackParam === 'approve') {
        if (projectFeedbackBucket(p) !== feedbackParam) return false
      } else if (feedbackParam === 'all') {
        if (projectFeedbackBucket(p) === null) return false
      }
      if (lateOnly && !isRunningLate(p)) return false
      if (needle) {
        const haystack = `${p.name ?? ''} ${p.brand ?? ''} ${p.business_unit ?? ''} ${p.project_template ?? ''} ${p.category ?? ''}`.toLowerCase()
        if (!haystack.includes(needle)) return false
      }
      return true
    })
  }, [projects, projectTemplate, brand, businessUnit, stage, search, lateOnly, feedbackParam])

  const selectedProject     = selected ? projects.find(p => p.id === selected) : null
  const clearFeedbackFilter = () => router.push('/projects')
  const anyFilterActive     = projectTemplate !== 'All' || brand !== 'All' || businessUnit !== 'All' || stage !== 'All' || search.trim().length > 0 || lateOnly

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

        {/* Filter row — Project Template, Brands, Business Unit, Stage + search */}
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <FilterSelect
            label="Project Template"
            value={projectTemplate}
            onChange={setProjectTemplate}
            options={templateOptions}
          />
          <FilterSelect
            label="Brands"
            value={brand}
            onChange={setBrand}
            options={brandOptions}
          />
          <FilterSelect
            label="Business Unit"
            value={businessUnit}
            onChange={setBusinessUnit}
            options={buOptions}
          />
          <FilterSelect
            label="Stage"
            value={stage}
            onChange={setStage}
            options={stageOptions}
          />
          <div className="flex-1 min-w-[200px] relative">
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search"
              className="w-full pl-8 pr-3 py-2 border-[1.5px] border-[#e8e6e3] rounded-lg text-[12.5px] bg-[#faf9f8] outline-none focus:border-[#D42020]"
            />
            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 text-[13px]">🔍</span>
          </div>
        </div>

        {/* Secondary toggles row — Running late + active-filter summary */}
        <div className="flex items-center gap-2 mb-5 flex-wrap">
          <button
            onClick={() => setLateOnly(v => !v)}
            className={`px-3 py-1.5 rounded-full border-[1.5px] text-[12px] font-semibold cursor-pointer transition-colors ${
              lateOnly ? 'text-white border-[#D42020]' : 'border-[#e8e6e3] text-gray-500 hover:border-gray-300 bg-white'
            }`}
            style={lateOnly ? { background: '#D42020' } : {}}
          >
            ⏱ Running late{lateCount > 0 && !lateOnly ? ` · ${lateCount}` : ''}
          </button>
          {anyFilterActive && (
            <button
              onClick={() => { setProjectTemplate('All'); setBrand('All'); setBusinessUnit('All'); setStage('All'); setSearch(''); setLateOnly(false) }}
              className="text-[12px] font-semibold text-gray-500 hover:text-[#D42020] cursor-pointer"
            >
              Clear all ✕
            </button>
          )}
          <span className="ml-auto text-[12px] text-gray-400">{filtered.length} project{filtered.length === 1 ? '' : 's'}</span>
        </div>

        {feedbackParam && FEEDBACK_FILTER_LABEL[feedbackParam] && (
          <div className="flex items-center gap-2 mb-4 px-3.5 py-2 rounded-lg border-[1.5px]" style={{ borderColor: '#D42020', background: 'rgba(212,32,32,0.05)' }}>
            <span className="text-[12.5px] font-semibold" style={{ color: '#D42020' }}>
              {FEEDBACK_FILTER_LABEL[feedbackParam]}
            </span>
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

function FilterSelect({ label, value, onChange, options }: {
  label: string
  value: string
  onChange: (v: string) => void
  options: string[]
}) {
  const active = value !== 'All'
  return (
    <div className="relative">
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        className={`appearance-none pl-3.5 pr-8 py-2 rounded-lg border-[1.5px] text-[12.5px] font-semibold cursor-pointer outline-none transition-colors ${
          active ? 'border-[#D42020] text-[#D42020] bg-red-50/40' : 'border-[#e8e6e3] text-gray-700 bg-white hover:border-gray-300'
        }`}
      >
        <option value="All">{label}</option>
        {options.map(opt => (
          <option key={opt} value={opt}>{opt}</option>
        ))}
      </select>
      <span className={`absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-[10px] ${active ? 'text-[#D42020]' : 'text-gray-400'}`}>▼</span>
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
