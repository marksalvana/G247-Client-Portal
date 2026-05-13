'use client'

import Link from 'next/link'
import { StatCard } from '@/components/ui/card'
import { Card } from '@/components/ui/card'
import { StatusBadge, PriorityTag } from '@/components/ui/badge'
import { Avatar } from '@/components/ui/avatar'
import { isCompleted } from '@/lib/monday/helpers'
import { SyncButton } from './sync-button'
import { RetainerSummaryCompact, sumRetainerProjects } from './retainer-summary'

export function AdminDashboard({ companies, projects, requests, pendingQuotesCount }: {
  companies: any[]
  projects: any[]
  requests: any[]
  pendingQuotesCount: number    // pending Monday quotes — drives "Quotes Pending"
}) {
  const activeClients  = companies.filter(c => c.status === 'active').length
  const openRequests   = requests.filter(r => r.status !== 'Completed').length
  const liveProjects   = projects.filter(p => !isCompleted(p.status)).length

  const projectsByCompany: Record<string, any[]> = {}
  projects.forEach(p => {
    if (!p.company_id) return
    ;(projectsByCompany[p.company_id] ??= []).push(p)
  })

  const retainerCompanies = companies.filter(c => c.retainer_hours_annual != null)

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <div className="mb-6 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>Superadmin</div>
          <h1 className="text-xl md:text-2xl font-extrabold">Agency Overview</h1>
        </div>
        <SyncButton />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 md:gap-3.5 mb-6 md:mb-7">
        <StatCard label="Active Clients"  value={activeClients}      sub={`${companies.length} total`} color="#22a861" icon="◈" />
        <StatCard label="Live Projects"   value={liveProjects}       sub="across all Monday boards"   color="#2563eb" icon="◆" />
        <Link href="/quotes" className="no-underline">
          <StatCard label="Quotes Pending"  value={pendingQuotesCount} sub="awaiting approval"          color="#D42020" icon="◎" />
        </Link>
        <StatCard label="Open Requests"   value={openRequests}       sub="need PM review"             color="#7c3aed" icon="⊕" />
      </div>

      {retainerCompanies.length > 0 && (
        <div className="mb-6 md:mb-7">
          <div className="text-[11px] font-bold uppercase tracking-[1.1px] text-gray-400 mb-2.5">Retainer health</div>
          <div className="flex flex-col gap-2.5">
            {retainerCompanies.map(c => (
              <RetainerSummaryCompact
                key={c.id}
                input={{
                  companyName:            c.name,
                  retainerHoursAnnual:    c.retainer_hours_annual,
                  // retainerHoursMtdTarget now comes from sumRetainerProjects
                  // (sum of Monday "Run-rate forecast F").
                  ...sumRetainerProjects(projectsByCompany[c.id] ?? []),
                }}
              />
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <Card>
          <div className="flex items-center justify-between mb-4">
            <div className="text-[15px] font-bold">Client Companies</div>
            <Link href="/admin/companies" className="text-[12.5px] font-semibold px-3 py-1.5 rounded-lg border border-[#e8e6e3] hover:border-gray-300 transition-colors">Manage →</Link>
          </div>
          {companies.map(c => {
            const list = projectsByCompany[c.id] ?? []
            const count = list.filter(p => !isCompleted(p.status)).length
            return (
              <div key={c.id} className="flex items-center gap-3 py-2.5 border-b border-[#e8e6e3] last:border-0">
                <Avatar initials={c.logo} size="md" color={c.status === 'inactive' ? '#ccc' : '#D42020'} />
                <div className="flex-1">
                  <div className="text-[13.5px] font-semibold">{c.name}</div>
                  <div className="text-[11.5px] text-gray-400">
                    {c.industry} · {count} project{count !== 1 ? 's' : ''}
                    {!c.monday_board_id && <span className="ml-1 text-amber-500">· no board linked</span>}
                  </div>
                </div>
                <StatusBadge status={c.status} />
              </div>
            )
          })}
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <div className="flex items-center justify-between mb-3.5">
              <div className="text-[15px] font-bold">New Requests</div>
              <Link href="/requests" className="text-[12.5px] font-semibold px-3 py-1.5 rounded-lg border border-[#e8e6e3] hover:border-gray-300 transition-colors">View all →</Link>
            </div>
            {requests.slice(0, 5).map(r => (
              <div key={r.id} className="py-2.5 border-b border-[#e8e6e3] last:border-0">
                <div className="flex items-center justify-between mb-1">
                  <div className="text-[13.5px] font-semibold">{r.title}</div>
                  <StatusBadge status={r.status} />
                </div>
                <div className="text-xs text-gray-400">{r.companies?.name} · <PriorityTag priority={r.priority} /></div>
              </div>
            ))}
            {requests.length === 0 && <div className="text-[13px] text-gray-400 py-4 text-center">No requests yet.</div>}
          </Card>
        </div>
      </div>
    </div>
  )
}
