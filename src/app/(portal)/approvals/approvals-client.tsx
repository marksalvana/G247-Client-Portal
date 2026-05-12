'use client'

import { useMemo, useState } from 'react'
import { Card, StatCard } from '@/components/ui/card'
import { StatusBadge } from '@/components/ui/badge'
import { EmptyState } from '@/components/ui/form'
import { formatDate } from '@/lib/utils'
import { ProjectExpand } from '../projects/project-expand'
import { QuoteCard } from '../quotes/quote-card'
import type { Quote } from '@/lib/monday/quotes'

type Tab = 'all' | 'quotes' | 'projects'

export function ApprovalsClient({
  profile,
  pendingProjects,
  pendingQuotes,
  quotesError,
  isStaff,
}: {
  profile: any
  pendingProjects: any[]
  pendingQuotes: Quote[]
  quotesError: string | null
  isStaff: boolean
}) {
  const [openProjectId, setOpenProjectId] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('all')

  const openProject = pendingProjects.find(p => p.id === openProjectId) ?? null
  const totalCount = pendingQuotes.length + pendingProjects.length

  const showQuotes   = tab !== 'projects' && pendingQuotes.length > 0
  const showProjects = tab !== 'quotes'   && pendingProjects.length > 0

  // Detail-panel layout: quotes/projects list on the left, ProjectExpand on
  // the right when a project is opened. h-full + overflow-hidden on the row
  // contains each column so list + detail scroll independently.
  return (
    <div className="flex flex-col md:flex-row h-full overflow-hidden">
      <div className={`${openProjectId ? 'hidden md:block md:w-[460px] md:flex-none md:border-r border-[#e8e6e3]' : 'w-full flex-1 min-h-0'} overflow-y-auto overscroll-contain px-4 md:px-9 pb-6 transition-all`}>
        {quotesError && (
          <div className="mb-5 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-[13px] text-red-700">
            Couldn't load quotes: {quotesError}
          </div>
        )}

        <div className="grid grid-cols-3 gap-2.5 md:gap-3.5 mb-5">
          <StatCard label="Total"    value={totalCount}            sub="awaiting you"  color="#1a1a1a" icon="◷" onClick={() => setTab('all')} />
          <StatCard label="Quotes"   value={pendingQuotes.length}  sub="pending"        color="#c97a10" icon="◎" onClick={() => setTab('quotes')} />
          <StatCard label="Projects" value={pendingProjects.length} sub="in approval"   color="#7c3aed" icon="◉" onClick={() => setTab('projects')} />
        </div>

        <div className="flex items-center gap-2 mb-4 flex-wrap">
          {(['all', 'quotes', 'projects'] as Tab[]).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-full text-[12.5px] font-semibold border transition-colors ${
                tab === t
                  ? 'bg-[#D42020] text-white border-[#D42020]'
                  : 'bg-white text-gray-600 border-[#e8e6e3] hover:border-gray-400'
              }`}
            >
              {t === 'all' ? 'All' : t === 'quotes' ? 'Quotes' : 'Projects'}
            </button>
          ))}
        </div>

        {totalCount === 0 ? (
          <EmptyState icon="✓" message="Nothing awaiting your approval right now." />
        ) : (
          <div className="flex flex-col gap-7">
            {showQuotes && (
              <section>
                <div className="text-[11px] font-bold uppercase tracking-[1.1px] text-gray-400 mb-3">
                  Quotes awaiting your approval
                </div>
                <div className="grid grid-cols-1 md:grid-cols-[repeat(auto-fill,minmax(360px,1fr))] gap-4">
                  {pendingQuotes.map(q => (
                    <QuoteCard key={q.mondayItemId} quote={q} isStaff={isStaff} />
                  ))}
                </div>
              </section>
            )}

            {showProjects && (
              <section>
                <div className="text-[11px] font-bold uppercase tracking-[1.1px] text-gray-400 mb-3">
                  Projects awaiting your approval
                </div>
                <div className="flex flex-col gap-2.5">
                  {pendingProjects.map(p => (
                    <ProjectApprovalCard
                      key={p.id}
                      project={p}
                      isOpen={openProjectId === p.id}
                      onOpen={() => setOpenProjectId(p.id)}
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      {openProject && (
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 md:px-9 pb-6 md:pt-1">
          <ProjectExpand project={openProject} showApprovalActions onClose={() => setOpenProjectId(null)} />
        </div>
      )}
    </div>
  )
}

function ProjectApprovalCard({ project: p, isOpen, onOpen }: {
  project: any
  isOpen: boolean
  onOpen: () => void
}) {
  // Surface the actual signal that put this project in the list — either
  // the matching stage or the matching active subitem name.
  const reason = useMemo(() => {
    const matches = (s: string | null | undefined) => (s ?? '').toLowerCase().includes('approv')
    if (matches(p.current_stage)) return p.current_stage as string
    if (matches(p.stage))         return p.stage as string
    const task = (p.tasks ?? []).find((t: any) =>
      t?.monday_state === 'active' && matches(t?.name)
    )
    return task?.name ?? null
  }, [p])

  return (
    <Card
      onClick={onOpen}
      className={isOpen ? '!border-[#D42020] !border-[1.5px] !bg-red-50/30' : ''}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-bold leading-snug break-words mb-1">{p.name}</div>
          <div className="text-[12.5px] text-gray-400 mb-1.5">
            {p.companies?.name ?? 'Unknown company'}
            {p.brand && <> · {p.brand}</>}
            {p.next_c_review_date && <> · Due {formatDate(p.next_c_review_date, { day: 'numeric', month: 'short', year: 'numeric' })}</>}
          </div>
          {reason && (
            <div className="text-[11.5px] font-semibold text-amber-700 bg-amber-50 inline-flex items-center px-2 py-0.5 rounded-full">
              ◷ {reason}
            </div>
          )}
        </div>
        <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
          <StatusBadge status={p.c_approval_status ?? 'Pending'} />
          {p.fast_track && (
            <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full"
              style={p.fast_track.toLowerCase().includes('fast')
                ? { background: 'rgba(212,32,32,0.12)', color: '#D42020' }
                : { background: '#f5f4f2', color: '#4a4a4a' }}>
              {p.fast_track}
            </span>
          )}
        </div>
      </div>
    </Card>
  )
}
