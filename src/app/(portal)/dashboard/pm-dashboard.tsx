'use client'

import { StatCard, Card } from '@/components/ui/card'
import { StatusBadge, PriorityTag } from '@/components/ui/badge'
import { Avatar } from '@/components/ui/avatar'
import { ProgressBar } from '@/components/ui/progress-bar'
import { EmptyState } from '@/components/ui/form'
import { formatDate } from '@/lib/utils'
import { isCompleted } from '@/lib/monday/helpers'
import { RetainerSummaryCompact, sumRetainerProjects } from './retainer-summary'

export function PMDashboard({ profile, projects, approvals, requests, companyPms }: {
  profile: any
  projects: any[]
  approvals: any[]
  requests: any[]
  companyPms: any[]
}) {
  const activeProjects = projects.filter(p => !isCompleted(p.status))
  const myClients = companyPms.map(cp => cp.companies).filter(Boolean)

  // Retainer health rows — only for clients that have a contract configured.
  const retainerCompanies = myClients.filter((c: any) => c?.retainer_hours_annual != null)

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <div className="mb-6">
        <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>Project Manager</div>
        <h1 className="text-xl md:text-2xl font-extrabold">Welcome, {profile.name.split(' ')[0]}</h1>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 md:gap-3.5 mb-6 md:mb-7">
        <StatCard label="My Clients"        value={myClients.length}        sub="active accounts"  color="#22a861" icon="◈" />
        <StatCard label="Active Projects"   value={activeProjects.length}   sub="in production"    color="#2563eb" icon="◆" />
        <StatCard label="Pending Approvals" value={approvals.length}        sub="awaiting clients" color="#7c3aed" icon="◉" />
        <StatCard label="Open Requests"     value={requests.filter(r => r.status !== 'Completed').length} sub="need attention" color="#D42020" icon="⊕" />
      </div>

      {retainerCompanies.length > 0 && (
        <div className="mb-6 md:mb-7">
          <div className="text-[11px] font-bold uppercase tracking-[1.1px] text-gray-400 mb-2.5">Retainer health by client</div>
          <div className="flex flex-col gap-2.5">
            {retainerCompanies.map((c: any) => (
              <RetainerSummaryCompact
                key={c.id}
                input={{
                  companyName:            c.name,
                  retainerHoursAnnual:    c.retainer_hours_annual,
                  // retainerHoursMtdTarget now comes from sumRetainerProjects
                  // (sum of Monday "Run-rate forecast F").
                  ...sumRetainerProjects(projects.filter(p => p.company_id === c.id)),
                }}
              />
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-[1fr_320px] gap-5">
        <div className="flex flex-col gap-4">
          <Card>
            <div className="text-[15px] font-bold mb-4">My Clients</div>
            {myClients.length === 0 ? <EmptyState message="No clients assigned" /> :
              myClients.map((c: any) => (
                <div key={c.id} className="flex items-center gap-3.5 py-3 border-b border-[#e8e6e3] last:border-0">
                  <Avatar initials={c.logo} size="lg" color="#D42020" />
                  <div className="flex-1">
                    <div className="text-[14px] font-bold mb-0.5">{c.name}</div>
                    <div className="text-[12.5px] text-gray-400">{c.industry}</div>
                  </div>
                  <StatusBadge status={c.status} />
                </div>
              ))
            }
          </Card>

          <Card>
            <div className="text-[15px] font-bold mb-1">Active Projects</div>
            {activeProjects.map(p => {
              const doneTasks = p.tasks?.filter((t: any) => isCompleted(t.status)).length ?? 0
              const totalTasks = p.tasks?.length ?? 0
              return (
                <div key={p.id} className="py-3 border-b border-[#e8e6e3] last:border-0">
                  <div className="flex justify-between items-start mb-1.5">
                    <div>
                      <div className="text-[14px] font-bold">{p.name}</div>
                      <div className="text-xs text-gray-400 mt-0.5">{p.category}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={p.status} />
                      <span className="text-[13px] font-bold">{p.progress}%</span>
                    </div>
                  </div>
                  <ProgressBar value={p.progress} height={3} />
                  <div className="flex justify-between mt-1.5 text-xs text-gray-400">
                    <span>Due {formatDate(p.next_c_review_date ?? p.est_end_date ?? p.due_date, { day: 'numeric', month: 'short' })}</span>
                    <span>{doneTasks}/{totalTasks} tasks</span>
                  </div>
                </div>
              )
            })}
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <Card>
            <div className="text-[15px] font-bold mb-3.5">New Requests</div>
            {requests.length === 0 ? <EmptyState icon="✓" message="No open requests" /> :
              requests.slice(0, 6).map(r => (
                <div key={r.id} className="py-2.5 border-b border-[#e8e6e3] last:border-0">
                  <div className="flex justify-between mb-1">
                    <div className="text-[13.5px] font-semibold">{r.title}</div>
                    <PriorityTag priority={r.priority} />
                  </div>
                  <div className="text-xs text-gray-400 mb-1.5">{r.companies?.name} · {formatDate(r.created_at, { day: 'numeric', month: 'short' })}</div>
                  <StatusBadge status={r.status} />
                </div>
              ))
            }
          </Card>

          <Card>
            <div className="text-[15px] font-bold mb-3.5">Awaiting Client Approval</div>
            {approvals.length === 0 ? <EmptyState icon="✓" message="Nothing pending" /> :
              approvals.map(a => (
                <div key={a.id} className="py-2.5 border-b border-[#e8e6e3] last:border-0">
                  <div className="text-[13.5px] font-semibold mb-0.5">{a.title}</div>
                  <div className="text-xs text-gray-400">{a.type} · {formatDate(a.created_at, { day: 'numeric', month: 'short' })}</div>
                </div>
              ))
            }
          </Card>
        </div>
      </div>
    </div>
  )
}
