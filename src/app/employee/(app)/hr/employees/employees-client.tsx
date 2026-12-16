'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Card, StatCard } from '@/components/ui/card'
import { Btn, EmptyState, Input } from '@/components/ui/form'
import { Avatar } from '@/components/ui/avatar'
import { RoleBadge, EmployeeStatus } from '@/components/hr/badges'
import { AddEmployeeModal } from '@/components/hr/add-employee-modal'
import { countryName } from '@/lib/countries'
import { EMPLOYMENT_TYPE_LABELS, ROLE_LABELS } from '@/lib/portal'
import { errorMessage, fmtShort, todayISO, addDays } from '@/lib/lms/shared'
import { summarizeBalance } from '@/lib/leave/shared'
import type { LeaveBalance, LeaveRequest, LeaveType, Profile } from '@/types'

type AccessRequestRow = { id: string; user_id: string; created_at: string; profile: Pick<Profile, 'id' | 'name' | 'email' | 'avatar_initials' | 'role' | 'company_id'> | null }

function csvEscape(v: unknown) { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }

export function EmployeesClient({ me, roles, year, people, types, balances, requests, onboarding, accessRequests }: {
  me: Profile; roles: string[]; year: number; people: Profile[]; types: LeaveType[]; balances: LeaveBalance[]
  requests: LeaveRequest[]; onboarding: Record<string, { done: number; total: number }>; accessRequests: AccessRequestRow[]
}) {
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'active' | 'inactive' | 'all'>('active')
  const [dept, setDept] = useState('all')
  const [role, setRole] = useState('all')
  const [country, setCountry] = useState('all')   // 'all' | 'none' | ISO code
  const [showAdd, setShowAdd] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)

  const today = todayISO()
  const byId = useMemo(() => new Map(people.map(p => [p.id, p])), [people])
  const annual = types.find(t => t.code === 'annual')
  const active = people.filter(p => p.employee_status !== 'inactive')
  const departments = [...new Set(people.map(p => p.department).filter(Boolean) as string[])].sort()
  const countries = [...new Set(people.map(p => p.country_code).filter(Boolean) as string[])].sort((a, b) => countryName(a).localeCompare(countryName(b)))
  const noCountry = active.filter(p => !p.country_code)
  const onLeaveToday = new Set(requests.filter(r => r.status === 'approved' && r.start_date <= today && r.end_date >= today).map(r => r.user_id))
  const newStarters = active.filter(p => p.start_date && p.start_date >= addDays(today, -30))

  const rows = people.filter(p => {
    if (status !== 'all' && (p.employee_status ?? 'active') !== status) return false
    if (dept !== 'all' && p.department !== dept) return false
    if (role !== 'all' && (role === 'hr' ? !(p.is_hr || p.role === 'superadmin') : p.role !== role)) return false
    if (country !== 'all' && (country === 'none' ? !!p.country_code : p.country_code !== country)) return false
    const q = search.trim().toLowerCase()
    return !q || `${p.name} ${p.email} ${p.job_title ?? ''} ${p.department ?? ''} ${p.location ?? ''} ${countryName(p.country_code)}`.toLowerCase().includes(q)
  })

  const annualFor = (p: Profile) => {
    if (!annual) return null
    const b = balances.find(x => x.user_id === p.id && x.leave_type_id === annual.id)
    return b ? summarizeBalance(annual, b, requests.filter(r => r.user_id === p.id), year) : null
  }

  const decide = async (id: string, action: 'approve' | 'decline') => {
    setBusy(id); setMsg(null)
    try {
      const res = await fetch(`/api/lms/admin/access-requests/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error ?? 'Action failed')
      setMsg({ tone: 'ok', text: action === 'approve' ? 'Access approved — employee record created.' : 'Request declined.' })
      router.refresh()
    } catch (e) { setMsg({ tone: 'err', text: errorMessage(e) }) } finally { setBusy(null) }
  }

  const exportCsv = () => {
    const header = ['Name', 'Email', 'Role', 'HR access', 'Job title', 'Department', 'Employment type', 'Manager', 'Start date', 'End date', 'Status', 'Phone', 'Location', 'Country', `Annual leave available (${year})`, 'Onboarding']
    const lines = [header.join(',')]
    for (const p of rows) {
      const a = annualFor(p), o = onboarding[p.id]
      lines.push([p.name, p.email, ROLE_LABELS[p.role], p.is_hr || p.role === 'superadmin' ? 'Yes' : 'No', p.job_title, p.department,
        EMPLOYMENT_TYPE_LABELS[p.employment_type ?? 'full_time'], p.manager_id ? byId.get(p.manager_id)?.name : '', p.start_date, p.end_date,
        p.employee_status === 'inactive' ? 'Deactivated' : 'Active', p.phone, p.location, countryName(p.country_code), a?.available ?? '', o?.total ? `${o.done}/${o.total}` : ''].map(csvEscape).join(','))
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }))
    a.download = `employee-records-${today}.csv`; a.click(); URL.revokeObjectURL(a.href)
  }

  const selectClass = 'px-3 py-2 border-[1.5px] border-[#e8e6e3] rounded-lg text-[13px] bg-white'

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <div className="flex items-end justify-between gap-3 flex-wrap mb-6">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>HR Management</div>
          <h1 className="text-xl md:text-2xl font-extrabold">Employee Records</h1>
          <p className="text-[13px] text-gray-400 mt-1">Add, update and offboard employees; manage their roles, accounts and leave credits.</p>
        </div>
        <Btn onClick={() => setShowAdd(true)} data-testid="add-employee-open">+ Add employee</Btn>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 mb-5">
        <StatCard label="Active employees" value={active.length} sub={`${departments.length} departments`} color="#1a1a1a" icon="▦" />
        <StatCard label="New starters" value={newStarters.length} sub="started in the last 30 days or starting soon" color="#22a861" icon="✦" />
        <StatCard label="On leave today" value={onLeaveToday.size} sub="approved leave" color="#2563eb" icon="◷" />
        <StatCard label="Deactivated" value={people.length - active.length} sub="offboarded, history kept" color="#6b7280" icon="⏻" />
      </div>

      {msg && <div className="mb-4 text-[13px] rounded-lg px-3 py-2" role="status" style={msg.tone === 'ok' ? { background: '#f0fdf4', color: '#15803d' } : { background: '#fef2f2', color: '#b91c1c' }}>{msg.text}</div>}

      {accessRequests.length > 0 && (
        <Card className="mb-5">
          <h2 className="text-[15px] font-bold mb-1">Employee Portal access requests</h2>
          <p className="text-[12px] text-gray-400 mb-2">People who signed up through the Employee Portal. Approving creates their employee record and assigns onboarding.</p>
          {accessRequests.map(r => (
            <div key={r.id} className="flex items-center gap-3 py-2.5 border-b border-[#f0eeed] last:border-0" data-testid="hr-access-request">
              <Avatar initials={r.profile?.avatar_initials ?? '?'} size="sm" color="#7c3aed" />
              <div className="flex-1 min-w-0">
                <div className="text-[13.5px] font-semibold truncate">{r.profile?.name ?? 'Unknown'}</div>
                <div className="text-[11.5px] text-gray-400 truncate">{r.profile?.email} · requested {fmtShort(r.created_at)}</div>
              </div>
              <Btn size="sm" variant="secondary" disabled={busy === r.id} onClick={() => decide(r.id, 'decline')}>Decline</Btn>
              <Btn size="sm" variant="success" disabled={busy === r.id} onClick={() => decide(r.id, 'approve')}>Approve</Btn>
            </div>
          ))}
        </Card>
      )}

      {noCountry.length > 0 && (
        <div className="mb-4 text-[13px] rounded-lg px-3 py-2 flex items-center gap-2 flex-wrap" style={{ background: '#fffbeb', color: '#b45309' }} data-testid="no-country-notice">
          <span><b>{noCountry.length} active employee{noCountry.length === 1 ? ' has' : 's have'} no country set</b>, so public holidays aren’t excluded from their leave.</span>
          <button className="font-semibold underline cursor-pointer" onClick={() => { setCountry('none'); setStatus('active') }}>Show them</button>
        </div>
      )}

      <Card className="!p-0 overflow-hidden">
        <div className="flex items-center gap-2.5 flex-wrap px-5 py-4 border-b border-[#e8e6e3]">
          <h2 className="text-[15px] font-bold mr-auto">Employees <span className="text-gray-400 font-semibold">{rows.length}</span></h2>
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, email, title…" className="!w-52" aria-label="Search employees" />
          <select aria-label="Department filter" value={dept} onChange={e => setDept(e.target.value)} className={selectClass}>
            <option value="all">All departments</option>{departments.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
          <select aria-label="Country filter" value={country} onChange={e => setCountry(e.target.value)} className={selectClass}>
            <option value="all">All countries</option>{countries.map(c => <option key={c} value={c}>{countryName(c)}</option>)}<option value="none">Country not set</option>
          </select>
          <select aria-label="Role filter" value={role} onChange={e => setRole(e.target.value)} className={selectClass}>
            <option value="all">All roles</option><option value="employee">Employees</option><option value="pm">Project Managers</option><option value="superadmin">Super Admins</option><option value="hr">HR access</option>
          </select>
          <select aria-label="Status filter" value={status} onChange={e => setStatus(e.target.value as typeof status)} className={selectClass}>
            <option value="active">Active</option><option value="inactive">Deactivated</option><option value="all">All statuses</option>
          </select>
          <Btn size="sm" variant="secondary" onClick={exportCsv}>Export CSV</Btn>
        </div>
        {rows.length === 0 ? <EmptyState icon="▦" message="No employees match" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead><tr className="text-left text-[11px] uppercase tracking-wide text-gray-400 border-b border-[#e8e6e3]">
                <th className="px-5 py-2.5 font-bold">Employee</th><th className="px-3 py-2.5 font-bold">Role</th><th className="px-3 py-2.5 font-bold">Position</th>
                <th className="px-3 py-2.5 font-bold">Manager</th><th className="px-3 py-2.5 font-bold">Country</th><th className="px-3 py-2.5 font-bold">Start date</th><th className="px-3 py-2.5 font-bold">Annual leave</th>
                <th className="px-3 py-2.5 font-bold">Onboarding</th><th className="px-5 py-2.5 font-bold">Status</th>
              </tr></thead>
              <tbody>
                {rows.map(p => {
                  const a = annualFor(p), o = onboarding[p.id]
                  return (
                    <tr key={p.id} className="border-b border-[#f0eeed] last:border-0 hover:bg-[#faf9f8] cursor-pointer" data-testid="employee-row"
                      onClick={() => router.push(`/employee/hr/employees/${p.id}`)}>
                      <td className="px-5 py-3">
                        <Link href={`/employee/hr/employees/${p.id}`} className="flex items-center gap-2.5 no-underline text-inherit" onClick={e => e.stopPropagation()}>
                          <Avatar initials={p.avatar_initials} size="sm" color={p.employee_status === 'inactive' ? '#c4c4c4' : '#1a1a1a'} />
                          <span className="min-w-0"><span className="block font-semibold">{p.name}{p.id === me.id && <span className="text-gray-400 font-normal"> (you)</span>}{onLeaveToday.has(p.id) && <span className="ml-1.5 text-[10.5px] font-bold px-1.5 py-px rounded-full" style={{ background: '#dbeafe', color: '#1d4ed8' }}>On leave</span>}</span>
                            <span className="block text-[11.5px] text-gray-400">{p.email}</span></span>
                        </Link>
                      </td>
                      <td className="px-3 py-3"><RoleBadge role={p.role} isHr={p.is_hr} /></td>
                      <td className="px-3 py-3 text-gray-600">{p.job_title ?? '—'}<div className="text-[11px] text-gray-400">{[p.department, EMPLOYMENT_TYPE_LABELS[p.employment_type ?? 'full_time']].filter(Boolean).join(' · ')}</div></td>
                      <td className="px-3 py-3 text-gray-600">{p.manager_id ? byId.get(p.manager_id)?.name ?? '—' : '—'}</td>
                      <td className="px-3 py-3 text-gray-600" data-testid="employee-country">{p.country_code ? countryName(p.country_code)
                        : <span className="text-[11px] font-bold px-1.5 py-px rounded-full" style={{ background: '#fef3c7', color: '#b45309' }}>Not set</span>}
                        {p.location && <div className="text-[11px] text-gray-400">{p.location}</div>}</td>
                      <td className="px-3 py-3 text-gray-600">{fmtShort(p.start_date)}{p.end_date && <div className="text-[11px] text-gray-400">ended {fmtShort(p.end_date)}</div>}</td>
                      <td className="px-3 py-3">{a ? <><b style={{ color: (a.available ?? 0) < 0 ? '#b91c1c' : undefined }}>{a.available}</b><span className="text-gray-400"> / {a.entitled} days</span></> : <span className="text-gray-300">—</span>}</td>
                      <td className="px-3 py-3 text-gray-600">{o?.total ? `${o.done}/${o.total}` : '—'}</td>
                      <td className="px-5 py-3"><EmployeeStatus status={p.employee_status} /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {showAdd && <AddEmployeeModal roles={roles} managers={active} countriesInUse={countries} onClose={() => setShowAdd(false)} />}
    </div>
  )
}
