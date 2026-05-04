'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card } from '@/components/ui/card'
import { StatusBadge } from '@/components/ui/badge'
import { Btn, EmptyState } from '@/components/ui/form'
import { formatDate } from '@/lib/utils'
import { ProjectExpand } from '../projects/project-expand'

export function ApprovalsClient({
  profile,
  pendingProjects,
  legacyApprovals,
}: {
  profile: any
  pendingProjects: any[]
  legacyApprovals: any[]
}) {
  const [openProjectId, setOpenProjectId] = useState<string | null>(null)
  const [legacy, setLegacy] = useState(legacyApprovals)

  const openProject = pendingProjects.find(p => p.id === openProjectId) ?? null

  const updateLegacyStatus = async (id: string, status: string) => {
    const supabase = createClient()
    await supabase.from('approvals').update({ status }).eq('id', id)
    setLegacy(legacy.map(a => a.id === id ? { ...a, status } : a))
  }

  return (
    <div className="flex flex-col md:flex-row h-full overflow-hidden">
      {/* List */}
      <div
        className={`${openProjectId ? 'hidden md:block md:w-[460px] md:flex-none' : 'w-full flex-1 min-h-0 md:flex-none'} p-4 md:p-7 overflow-y-auto overscroll-contain md:border-r border-[#e8e6e3] transition-all`}
      >
        <div className="mb-6">
          <h1 className="text-2xl font-extrabold">Approvals</h1>
          <p className="text-[13.5px] text-gray-400 mt-1">Projects waiting on your sign-off, plus any legacy approval items.</p>
        </div>

        {/* Pending projects */}
        <section className="mb-8">
          <div className="text-[11px] font-bold uppercase tracking-[1.1px] text-gray-400 mb-3">Pending client approval</div>
          {pendingProjects.length === 0 ? (
            <EmptyState message="Nothing waiting on your approval right now" />
          ) : (
            <div className="flex flex-col gap-2.5">
              {pendingProjects.map(p => (
                <Card
                  key={p.id}
                  onClick={() => setOpenProjectId(p.id)}
                  className={openProjectId === p.id ? '!border-[#D42020] !border-[1.5px] !bg-red-50/30' : ''}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-[15px] font-bold leading-snug break-words mb-1">{p.name}</div>
                      <div className="text-[12.5px] text-gray-400">
                        {p.companies?.name ?? 'Unknown company'}
                        {p.brand && <> · {p.brand}</>}
                        {p.next_c_review_date && <> · Due {formatDate(p.next_c_review_date, { day: 'numeric', month: 'short', year: 'numeric' })}</>}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                      <StatusBadge status={p.c_approval_status ?? 'On Approval'} />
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
              ))}
            </div>
          )}
        </section>

        {/* Legacy approval rows (non-Monday) */}
        {legacy.length > 0 && (
          <section>
            <div className="text-[11px] font-bold uppercase tracking-[1.1px] text-gray-400 mb-3">Other approvals</div>
            <div className="flex flex-col gap-2.5">
              {legacy.map(a => (
                <Card key={a.id}>
                  <div className="flex items-center gap-4 flex-wrap">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2.5 mb-1 flex-wrap">
                        <span className="text-[15px] font-bold">{a.title}</span>
                        <StatusBadge status={a.status} />
                      </div>
                      <div className="text-[12.5px] text-gray-400">
                        {a.type} · {a.projects?.name} · Submitted {formatDate(a.created_at, { day: 'numeric', month: 'short', year: 'numeric' })}
                      </div>
                    </div>

                    {a.status === 'Pending' && (
                      <div className="flex gap-2 flex-shrink-0 flex-wrap">
                        <Btn variant="success" onClick={() => updateLegacyStatus(a.id, 'Approved')}>✓ Approve</Btn>
                        <Btn variant="secondary" onClick={() => updateLegacyStatus(a.id, 'Changes Requested')}>Request Changes</Btn>
                        {a.sites?.bugherd_url && (
                          <a href={a.sites.bugherd_url} target="_blank" rel="noopener noreferrer"
                            className="px-4 py-2 border-[1.5px] rounded-lg text-[13px] font-semibold no-underline transition-colors hover:bg-red-50"
                            style={{ borderColor: '#D42020', color: '#D42020' }}>
                            View in BugHerd ↗
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Detail panel */}
      {openProject && (
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 md:p-7">
          <ProjectExpand project={openProject} showApprovalActions onClose={() => setOpenProjectId(null)} />
        </div>
      )}
    </div>
  )
}
