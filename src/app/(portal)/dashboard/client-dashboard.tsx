'use client'

import { useState } from 'react'
import Link from 'next/link'
import { StatCard, Card } from '@/components/ui/card'
import { StatusBadge, PriorityTag } from '@/components/ui/badge'
import { ProgressBar } from '@/components/ui/progress-bar'
import { Btn } from '@/components/ui/form'
import { formatDate, formatCurrency } from '@/lib/utils'
import { isCompleted, isAwaitingFeedback, projectFeedbackBucket } from '@/lib/monday/helpers'
import { RetainerSummaryCompact, sumRetainerProjects } from './retainer-summary'

export function ClientDashboard({ profile, company, projects, retainerProjects, quotes, approvals, pendingQuotesCount, pendingApprovalsCount }: {
  profile: any
  company: any
  projects: any[]              // email-filtered: drives the active-projects + todos sections
  retainerProjects: any[]      // company-wide: drives the retainer roll-up so everyone in a company sees the same report
  quotes: any[]
  approvals: any[]
  pendingQuotesCount: number       // pending Monday quotes for this client (drives "Quotes Pending")
  pendingApprovalsCount: number    // = pendingQuotesCount + pending project approvals (drives "Items to Approve")
}) {
  const pendingQuotes    = quotes.filter(q => q.status === 'Awaiting Approval')
  const pendingApprovals = approvals.filter(a => a.status === 'Pending')
  const activeProjects   = projects.filter(p => !isCompleted(p.status))

  // Project-level feedback buckets, used for the "Needs Your Feedback"
  // counter and the priorities list (kept separate from the Monday-quote
  // and approvals-page counts above).
  const projectsAtQuote   = activeProjects.filter(p => projectFeedbackBucket(p) === 'quote')
  const projectsAtApprove = activeProjects.filter(p => projectFeedbackBucket(p) === 'approve')
  const needsFeedbackCount = projectsAtQuote.length + projectsAtApprove.length

  const [todos, setTodos] = useState([
    ...projectsAtApprove.slice(0, 2).map(p => ({ id: `proj-appr-${p.id}`, text: `Approve: ${p.name}`, priority: 'High', done: false })),
    ...projectsAtQuote.slice(0, 2).map(p => ({ id: `proj-quote-${p.id}`, text: `Review quote: ${p.name}`, priority: 'High', done: false })),
    ...pendingApprovals.slice(0, 2).map(a => ({ id: `appr-${a.id}`, text: `Approve: ${a.title}`, priority: 'High', done: false })),
    ...pendingQuotes.slice(0, 1).map(q => ({ id: `quote-${q.id}`, text: `Review quote: ${q.title}`, priority: 'Medium', done: false })),
  ])

  const today = new Date().toLocaleDateString('en-AU', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <div className="mb-6 md:mb-7">
        <div className="text-xs text-gray-400 mb-1">{today}</div>
        <div className="flex items-end justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-[20px] md:text-[26px] font-extrabold">Good morning, {profile.name.split(' ')[0]} 👋</h1>
            <p className="text-[13px] md:text-[14px] text-gray-400 mt-1">Here's your overview for {company?.name}.</p>
          </div>
          <Link
            href="/requests"
            className="inline-block px-5 py-3 rounded-lg text-white font-bold text-[14px] hover:opacity-90 transition-opacity no-underline"
            style={{ background: '#D42020' }}
          >
            + New Request
          </Link>
        </div>
      </div>

      {company?.retainer_hours_annual && (
        <div className="mb-6 md:mb-7">
          <RetainerSummaryCompact
            input={{
              companyName:            company.name,
              retainerHoursAnnual:    company.retainer_hours_annual,
              // retainerHoursMtdTarget is now sourced from
              // sumRetainerProjects (sum of Monday "Run-rate forecast F"
              // across the company's active projects) — overrides the
              // legacy manual company field if both exist.
              ...sumRetainerProjects(retainerProjects),
            }}
          />
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 md:gap-3.5 mb-6 md:mb-7">
        <Link href="/projects" className="no-underline">
          <StatCard label="Active Projects"     value={activeProjects.length}     sub="in production"     color="#2563eb" icon="◈" />
        </Link>
        <Link href="/projects?feedback=all" className="no-underline">
          <StatCard label="Needs Your Feedback" value={needsFeedbackCount}         sub="action required"   color="#c97a10" icon="◷" />
        </Link>
        <Link href="/quotes" className="no-underline">
          <StatCard label="Quotes Pending"      value={pendingQuotesCount}    sub="awaiting approval" color="#D42020" icon="◎" />
        </Link>
        <Link href="/approvals" className="no-underline">
          <StatCard label="Items to Approve"    value={pendingApprovalsCount} sub="review required"   color="#7c3aed" icon="◉" />
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[1fr_340px] gap-5">
        <div className="flex flex-col gap-5">
          {/* Priorities */}
          <Card>
            <div className="flex justify-between items-center mb-4">
              <div className="text-[15px] font-bold">Today's Priorities</div>
              <span className="text-xs text-gray-400">{todos.filter(t => !t.done).length} remaining</span>
            </div>
            {todos.length === 0 ? (
              <div className="py-6 text-center text-gray-400">
                <div className="text-2xl mb-2">✓</div>
                <div className="text-[14px] font-semibold">All caught up!</div>
              </div>
            ) : todos.map(t => (
              <label key={t.id} className="flex items-start gap-3 py-2 border-b border-[#e8e6e3] last:border-0 cursor-pointer">
                <input type="checkbox" checked={t.done} onChange={() => setTodos(todos.map(x => x.id === t.id ? { ...x, done: !x.done } : x))}
                  className="mt-0.5 accent-[#D42020] w-4 h-4" />
                <span className={`flex-1 text-[14px] ${t.done ? 'line-through text-gray-400' : ''}`}>{t.text}</span>
                <PriorityTag priority={t.priority} />
              </label>
            ))}
          </Card>

          {/* Live projects */}
          <Card>
            <div className="flex justify-between items-center mb-1">
              <div className="text-[15px] font-bold">Live Projects</div>
              <Link href="/projects" className="text-[12.5px] font-semibold text-[#D42020] hover:text-[#b01818]">View all →</Link>
            </div>
            {activeProjects.slice(0, 5).map(p => (
              <Link key={p.id} href="/projects" className="block">
                <div className="flex items-center gap-3.5 py-3.5 border-b border-[#e8e6e3] last:border-0 hover:bg-[#faf9f8] -mx-5 px-5 transition-colors">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="text-[14px] font-bold">{p.name}</span>
                      <StatusBadge status={p.status} />
                    </div>
                    <div className="text-xs text-gray-400 mb-2">{p.category} · Due {formatDate(p.next_c_review_date ?? p.est_end_date ?? p.due_date, { day: 'numeric', month: 'short' })}</div>
                    <ProgressBar value={p.progress} height={3} />
                  </div>
                  <div className="text-right min-w-[50px]">
                    <div className="text-[22px] font-extrabold" style={{ color: p.progress === 100 ? '#22a861' : '#1a1a1a' }}>{p.progress}%</div>
                  </div>
                </div>
              </Link>
            ))}
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          {/* Quick actions */}
          <Card>
            <div className="text-[15px] font-bold mb-3.5">Quick Actions</div>
            {[
              { label: 'New Request',              href: '/requests',                          icon: '◆' },
              { label: 'Website Change (BugHerd)', href: '/sites',                              icon: '⬡' },
              { label: 'Email Briefing',           href: '/requests?type=approved_emails',      icon: '◉' },
              { label: 'Cat Ad',                   href: '/requests?type=cat_ads',              icon: '▲' },
            ].map(a => (
              <Link key={a.label} href={a.href}
                className="flex items-center gap-2.5 w-full px-3 py-2.5 mb-1.5 border-[1.5px] border-[#e8e6e3] rounded-lg text-[13.5px] font-medium hover:border-[#D42020] hover:text-[#D42020] transition-colors">
                <span className="opacity-50">{a.icon}</span> {a.label}
              </Link>
            ))}
          </Card>

          {/* Pending quotes */}
          {pendingQuotes.length > 0 && (
            <Card>
              <div className="flex justify-between items-center mb-3.5">
                <div className="text-[15px] font-bold">Quotes Awaiting Approval</div>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-50 text-[#D42020]">{pendingQuotes.length}</span>
              </div>
              {pendingQuotes.map(q => (
                <div key={q.id} className="p-3.5 bg-[#faf9f8] rounded-lg border border-[#e8e6e3] mb-2">
                  <div className="text-[13.5px] font-semibold mb-1">{q.title}</div>
                  <div className="flex justify-between items-center mb-2.5">
                    <span className="text-xl font-extrabold text-[#D42020]">{formatCurrency(q.amount)}</span>
                    <span className="text-[11px] text-gray-400">Expires {formatDate(q.expires_date, { day: 'numeric', month: 'short' })}</span>
                  </div>
                  <Link href="/quotes">
                    <Btn className="w-full" size="sm">View Quote</Btn>
                  </Link>
                </div>
              ))}
            </Card>
          )}

          {/* Pending approvals */}
          {pendingApprovals.length > 0 && (
            <Card>
              <div className="flex justify-between items-center mb-3.5">
                <div className="text-[15px] font-bold">Awaiting Your Approval</div>
                <Link href="/approvals" className="text-[12.5px] font-semibold text-[#D42020]">View all →</Link>
              </div>
              {pendingApprovals.map(a => (
                <div key={a.id} className="flex items-center gap-2.5 py-2.5 border-b border-[#e8e6e3] last:border-0">
                  <div className="flex-1">
                    <div className="text-[13.5px] font-semibold">{a.title}</div>
                    <div className="text-[11.5px] text-gray-400">{a.type} · {formatDate(a.created_at, { day: 'numeric', month: 'short' })}</div>
                  </div>
                  <Link href="/approvals" className="text-[12.5px] font-semibold text-[#D42020]">Review →</Link>
                </div>
              ))}
            </Card>
          )}
        </div>
      </div>

    </div>
  )
}
