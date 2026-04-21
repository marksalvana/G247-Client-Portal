'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card } from '@/components/ui/card'
import { StatusBadge } from '@/components/ui/badge'
import { Btn, EmptyState } from '@/components/ui/form'
import { ProgressBar } from '@/components/ui/progress-bar'
import { formatDate } from '@/lib/utils'
import { OnHoldDetailModal } from './on-hold-detail-modal'

export function ApprovalsClient({ profile, approvals, onHoldProjects }: {
  profile: any
  approvals: any[]
  onHoldProjects: any[]
}) {
  const [local, setLocal] = useState(approvals)
  const [projects, setProjects] = useState(onHoldProjects)
  const [openProjectId, setOpenProjectId] = useState<string | null>(null)

  const update = async (id: string, status: string) => {
    const supabase = createClient()
    await supabase.from('approvals').update({ status }).eq('id', id)
    setLocal(local.map(a => a.id === id ? { ...a, status } : a))
  }

  const onCommentAdded = (projectId: string, comment: any) => {
    setProjects(projects.map(p =>
      p.id === projectId
        ? { ...p, project_comments: [...(p.project_comments ?? []), comment] }
        : p
    ))
  }

  const openProject = projects.find(p => p.id === openProjectId)

  return (
    <div className="p-9 overflow-y-auto h-full">
      <div className="mb-6">
        <h1 className="text-2xl font-extrabold">Approvals</h1>
      </div>

      {projects.length > 0 && (
        <div className="mb-8">
          <div className="text-[11px] font-bold uppercase tracking-[1.1px] text-gray-400 mb-3">On Hold — awaiting client or quote approval</div>
          <div className="flex flex-col gap-3">
            {projects.map(p => {
              const commentCount = p.project_comments?.length ?? 0
              return (
                <Card key={p.id} onClick={() => setOpenProjectId(p.id)}>
                  <div className="flex items-center gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-2.5 mb-1">
                        <span className="text-[15px] font-bold">{p.name}</span>
                        <StatusBadge status={p.status} />
                      </div>
                      <div className="text-[12.5px] text-gray-400">
                        {p.companies?.name ?? 'Unknown company'} · {p.category}
                        {p.due_date && <> · Due {formatDate(p.due_date, { day: 'numeric', month: 'short', year: 'numeric' })}</>}
                        {commentCount > 0 && <> · {commentCount} comment{commentCount === 1 ? '' : 's'}</>}
                      </div>
                    </div>
                    <div className="w-40 flex items-center gap-3">
                      <ProgressBar value={p.progress ?? 0} height={4} />
                      <span className="text-[13px] font-bold w-10 text-right">{p.progress ?? 0}%</span>
                    </div>
                  </div>
                </Card>
              )
            })}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3">
        {local.length === 0 && projects.length === 0 && (
          <EmptyState icon="✓" message="No approvals pending" />
        )}
        {local.map(a => (
          <Card key={a.id}>
            <div className="flex items-center gap-4">
              <div className="w-22 h-16 rounded-lg flex-shrink-0 flex items-center justify-center text-[9px] font-mono text-gray-300" style={{ background: 'repeating-linear-gradient(45deg,#f0eeed,#f0eeed 4px,#e8e6e3 4px,#e8e6e3 8px)', minWidth: 88 }}>
                preview
              </div>

              <div className="flex-1">
                <div className="flex items-center gap-2.5 mb-1">
                  <span className="text-[15px] font-bold">{a.title}</span>
                  <StatusBadge status={a.status} />
                </div>
                <div className="text-[12.5px] text-gray-400">
                  {a.type} · {a.projects?.name} · Submitted {formatDate(a.created_at, { day: 'numeric', month: 'short', year: 'numeric' })}
                </div>
              </div>

              {a.status === 'Pending' && (
                <div className="flex gap-2 flex-shrink-0">
                  <Btn variant="success" onClick={() => update(a.id, 'Approved')}>✓ Approve</Btn>
                  <Btn variant="secondary" onClick={() => update(a.id, 'Changes Requested')}>Request Changes</Btn>
                  {a.sites?.bugherd_url && (
                    <a href={a.sites.bugherd_url} target="_blank" rel="noopener noreferrer"
                      className="px-4 py-2 border-[1.5px] rounded-lg text-[13px] font-semibold no-underline transition-colors hover:bg-red-50"
                      style={{ borderColor: '#D42020', color: '#D42020' }}>
                      View in BugHerd ↗
                    </a>
                  )}
                </div>
              )}
              {a.status !== 'Pending' && <StatusBadge status={a.status} />}
            </div>
          </Card>
        ))}
      </div>

      {openProject && (
        <OnHoldDetailModal
          profile={profile}
          project={openProject}
          onClose={() => setOpenProjectId(null)}
          onCommentAdded={c => onCommentAdded(openProject.id, c)}
        />
      )}
    </div>
  )
}
