'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Btn, Field, Input, Select } from '@/components/ui/form'
import { Modal } from '@/components/ui/modal'
import { Avatar } from '@/components/ui/avatar'
import { ProgressBar } from '@/components/ui/progress-bar'
import { RoleBadge, EmployeeStatus } from '@/components/hr/badges'
import { CountrySelect } from '@/components/hr/country-select'
import { countryName } from '@/lib/countries'
import { holidaysHref } from '@/lib/settings'
import { EMPLOYMENT_TYPE_LABELS, ROLE_LABELS } from '@/lib/portal'
import { errorMessage, fmtShort, todayISO } from '@/lib/lms/shared'
import { fmtRange, LEAVE_STATUS_STYLES, summarizeBalance } from '@/lib/leave/shared'
import { RatingBadge, StagePill, fmtPeriod } from '@/components/performance/review-ui'
import { reviewTypeLabel } from '@/lib/performance/shared'
import type { LeaveBalance, LeaveRequest, LeaveType, PerformanceReview, Profile } from '@/types'

type Account = { providers: string[]; lastSignIn: string | null; createdAt: string; bannedUntil: string | null }
type Msg = { tone: 'ok' | 'err'; text: string } | null

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json?.error ?? `Request failed (${res.status})`)
  return json
}

function Section({ title, sub, children, testId }: { title: string; sub?: string; children: React.ReactNode; testId?: string }) {
  return (
    <Card data-testid={testId}>
      <h2 className="text-[15px] font-bold">{title}</h2>
      {sub && <p className="text-[12px] text-gray-400 mt-0.5">{sub}</p>}
      <div className="mt-4">{children}</div>
    </Card>
  )
}

export function EmployeeRecordClient({ me, person, canManage, roles, created, account, year, types, balances, requests, managers, onboarding, reviews, countriesInUse, holidayCounts }: {
  me: Profile; person: Profile; canManage: boolean; roles: string[]; created: boolean; account: Account; year: number
  types: LeaveType[]; balances: LeaveBalance[]; requests: LeaveRequest[]; managers: Profile[]; onboarding: { done: number; total: number }
  reviews: PerformanceReview[]; countriesInUse: string[]; holidayCounts: Record<string, number>
}) {
  const router = useRouter()
  const isSelf = me.id === person.id
  const inactive = person.employee_status === 'inactive'
  const readOnly = !canManage
  const [msg, setMsg] = useState<Msg>(created ? { tone: 'ok', text: `${person.name} was added. Onboarding trainings and leave credits are set up.` } : null)
  const [busy, setBusy] = useState<string | null>(null)
  const [details, setDetails] = useState({
    name: person.name, job_title: person.job_title ?? '', department: person.department ?? '', employment_type: person.employment_type ?? 'full_time',
    manager_id: person.manager_id ?? '', start_date: person.start_date ?? '', end_date: person.end_date ?? '', phone: person.phone ?? '', location: person.location ?? '',
    country_code: person.country_code ?? '',
  })
  const [access, setAccess] = useState({ role: person.role, is_hr: !!person.is_hr })
  const [email, setEmail] = useState(person.email)
  const [password, setPassword] = useState('')
  const [modal, setModal] = useState<'deactivate' | 'delete' | null>(null)

  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key); setMsg(null)
    try { await fn(); setMsg({ tone: 'ok', text: ok }); router.refresh(); return true }
    catch (e) { setMsg({ tone: 'err', text: errorMessage(e) }); return false }
    finally { setBusy(null) }
  }
  const patch = (body: Record<string, unknown>) => call(`/api/hr/employees/${person.id}`, 'PATCH', body)

  const roleOptions = roles.includes(person.role) ? roles : [person.role, ...roles]
  const accessLocked = readOnly || isSelf

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <Link href="/employee/hr/employees" className="text-[12.5px] font-semibold text-gray-400 hover:text-gray-600">← Employee Records</Link>

      {/* Header */}
      <Card className="mt-3 mb-4">
        <div className="flex items-center gap-4 flex-wrap">
          <Avatar initials={person.avatar_initials} size="lg" color={inactive ? '#c4c4c4' : '#1a1a1a'} />
          <div className="flex-1 min-w-[220px]">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-extrabold" data-testid="record-name">{person.name}</h1>
              <RoleBadge role={person.role} isHr={person.is_hr} /><EmployeeStatus status={person.employee_status} />
            </div>
            <div className="text-[13px] text-gray-400 mt-0.5">
              {[person.job_title, person.department].filter(Boolean).join(' · ') || 'No position set'}{person.country_code ? ` · ${countryName(person.country_code)}` : ''} · {person.email}
              {inactive && person.end_date ? ` · ended ${fmtShort(person.end_date)}` : ''}
            </div>
          </div>
          {canManage && !isSelf && (
            <div className="flex gap-2">
              {inactive
                ? <Btn variant="success" disabled={busy === 'status'} onClick={() => run('status', () => call(`/api/hr/employees/${person.id}/status`, 'POST', { action: 'reactivate' }), `${person.name} reactivated — they can sign in again.`)}>Reactivate</Btn>
                : <Btn variant="secondary" onClick={() => setModal('deactivate')} data-testid="deactivate-open">Deactivate</Btn>}
              <Btn variant="danger" onClick={() => setModal('delete')} data-testid="delete-open">Delete</Btn>
            </div>
          )}
        </div>
        {readOnly && <div className="mt-3 text-[12.5px] text-gray-500 bg-[#faf9f8] rounded-lg px-3 py-2">Super admin records can only be changed by a super admin.</div>}
        {inactive && <div className="mt-3 text-[12.5px] rounded-lg px-3 py-2" style={{ background: '#f3f4f6', color: '#4b5563' }}>This employee is deactivated: they can’t sign in, and their history is kept. Reactivate to restore access.</div>}
      </Card>

      {msg && <div className="mb-4 text-[13px] rounded-lg px-3 py-2" role="status" style={msg.tone === 'ok' ? { background: '#f0fdf4', color: '#15803d' } : { background: '#fef2f2', color: '#b91c1c' }}>{msg.text}</div>}

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_380px] gap-4">
        <div className="flex flex-col gap-4 min-w-0">
          {/* Employment details */}
          <Section title="Employment details" testId="section-details">
            <fieldset disabled={readOnly} className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Field label="Full name" required><Input value={details.name} onChange={e => setDetails({ ...details, name: e.target.value })} aria-label="Full name" /></Field>
              <Field label="Job title"><Input value={details.job_title} onChange={e => setDetails({ ...details, job_title: e.target.value })} aria-label="Job title" /></Field>
              <Field label="Department"><Input value={details.department} onChange={e => setDetails({ ...details, department: e.target.value })} aria-label="Department" /></Field>
              <Field label="Employment type">
                <Select value={details.employment_type} onChange={e => setDetails({ ...details, employment_type: e.target.value as typeof details.employment_type })} aria-label="Employment type">
                  {Object.entries(EMPLOYMENT_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </Select>
              </Field>
              <Field label="Manager">
                <Select value={details.manager_id} onChange={e => setDetails({ ...details, manager_id: e.target.value })} aria-label="Manager">
                  <option value="">— None —</option>{managers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                </Select>
              </Field>
              <Field label="Country">
                <CountrySelect value={details.country_code} onChange={v => setDetails({ ...details, country_code: v })} inUse={countriesInUse} aria-label="Country" />
                <CountryHint code={details.country_code} saved={details.country_code === (person.country_code ?? '')} year={year} holidayCounts={holidayCounts} />
              </Field>
              <Field label="Location"><Input value={details.location} onChange={e => setDetails({ ...details, location: e.target.value })} placeholder="City or “Remote”" aria-label="Location" /></Field>
              <Field label="Phone"><Input value={details.phone} onChange={e => setDetails({ ...details, phone: e.target.value })} aria-label="Phone" /></Field>
              <Field label="Start date"><Input type="date" value={details.start_date} onChange={e => setDetails({ ...details, start_date: e.target.value })} aria-label="Start date" /></Field>
              {inactive && <Field label="End date"><Input type="date" value={details.end_date} onChange={e => setDetails({ ...details, end_date: e.target.value })} aria-label="End date" /></Field>}
            </fieldset>
            {!readOnly && (
              <div className="flex justify-end mt-4">
                <Btn disabled={busy === 'details'} onClick={() => run('details', () => patch({ ...details, ...(inactive ? {} : { end_date: undefined }) }), 'Employment details saved')}>Save details</Btn>
              </div>
            )}
          </Section>

          {/* Performance */}
          <Section title="Performance reviews" sub={isSelf ? 'Your own reviews are recorded by another HR team member. See them under My reviews.' : 'Drafts are visible to HR only until shared.'} testId="section-performance">
            {isSelf ? (
              <Link href="/employee/hr/performance?tab=my" className="text-[13px] font-semibold" style={{ color: '#D42020' }}>My reviews →</Link>
            ) : (
              <>
                {reviews.length === 0 ? <div className="text-[13px] text-gray-400 py-1">No performance reviews recorded.</div> : reviews.slice(0, 5).map(r => (
                  <Link key={r.id} href={`/employee/hr/performance/${r.id}`} className="flex items-center gap-3 py-2.5 border-b border-[#f0eeed] last:border-0 text-[13px] no-underline text-inherit hover:bg-[#faf9f8] -mx-2 px-2 rounded-lg flex-wrap" data-testid="record-review-row">
                    <span className="flex-1 min-w-[180px]"><b>{reviewTypeLabel(r.review_type)}</b><span className="text-gray-400"> · {fmtPeriod(r)}</span></span>
                    <RatingBadge value={r.overall_rating} />
                    <StagePill review={r} />
                  </Link>
                ))}
                <div className="flex justify-between items-center mt-3">
                  <Link href="/employee/hr/performance" className="text-[12px] font-semibold" style={{ color: '#D42020' }}>All reviews →</Link>
                  {canManage && !inactive && <Link href={`/employee/hr/performance?new=${person.id}`} className="text-[12.5px] font-bold px-3 py-1.5 rounded-lg text-white no-underline" style={{ background: '#D42020' }} data-testid="record-new-review">+ New review</Link>}
                </div>
              </>
            )}
          </Section>

          {/* Leave credits */}
          <Section title={`Leave credits · ${year}`} sub="Entitlement plus adjustment; used and pending come from leave requests." testId="section-credits">
            <LeaveCredits year={year} types={types} balances={balances} requests={requests} readOnly={readOnly || inactive} onMsg={setMsg} />
            <div className="mt-5">
              <div className="flex items-center justify-between mb-1">
                <h3 className="text-[13px] font-bold">Recent leave</h3>
                <Link href="/employee/leave?tab=all" className="text-[12px] font-semibold" style={{ color: '#D42020' }}>All leave requests →</Link>
              </div>
              {requests.length === 0 ? <div className="text-[13px] text-gray-400 py-2">No leave filed.</div> : requests.slice(0, 5).map(r => {
                const s = LEAVE_STATUS_STYLES[r.status]; const t = types.find(x => x.id === r.leave_type_id)
                return (
                  <div key={r.id} className="flex items-center gap-3 py-2 border-b border-[#f0eeed] last:border-0 text-[13px]" data-testid="record-leave-row">
                    <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: t?.color }} />
                    <span className="flex-1 min-w-0"><b>{t?.name}</b> · {fmtRange(r.start_date, r.end_date, r.half_day)}{r.review_note ? <span className="text-gray-400"> · {r.review_note}</span> : null}</span>
                    <span className="font-semibold">{Number(r.days)}d</span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold" style={{ background: s.bg, color: s.fg }}>{s.label}</span>
                  </div>
                )
              })}
            </div>
          </Section>
        </div>

        <div className="flex flex-col gap-4">
          {/* Role & access */}
          <Section title="Role & access" sub={isSelf ? 'You can’t change your own role or HR access.' : undefined} testId="section-access">
            <fieldset disabled={accessLocked} className="flex flex-col gap-3">
              <Field label="Role">
                <Select value={access.role} onChange={e => setAccess({ ...access, role: e.target.value as Profile['role'] })} aria-label="Role">
                  {roleOptions.map(r => <option key={r} value={r} disabled={!roles.includes(r)}>{ROLE_LABELS[r]}</option>)}
                </Select>
              </Field>
              <p className="text-[11.5px] text-gray-400 -mt-1">Project Managers also get the Client Portal. Employees use the Employee Portal only.</p>
              {access.role === 'superadmin'
                ? <div className="text-[12.5px] text-gray-500">Super admins always have HR access.</div>
                : (
                  <label className="flex items-start gap-2.5 text-[13.5px] cursor-pointer">
                    <input type="checkbox" className="mt-1 accent-[#D42020]" checked={access.is_hr} onChange={e => setAccess({ ...access, is_hr: e.target.checked })} data-testid="record-hr-toggle" />
                    <span><b>HR access</b><span className="block text-[12px] text-gray-400">Manage employee records, leave and credits.</span></span>
                  </label>
                )}
            </fieldset>
            {!accessLocked && (
              <div className="flex justify-end mt-3">
                <Btn size="sm" disabled={busy === 'access' || (access.role === person.role && access.is_hr === !!person.is_hr)}
                  onClick={() => run('access', () => patch(access), 'Role & access updated')}>Save role & access</Btn>
              </div>
            )}
          </Section>

          {/* Account */}
          <Section title="Account" testId="section-account">
            <div className="flex flex-col gap-3 text-[13px]">
              <Field label="Sign-in email">
                <div className="flex gap-2">
                  <Input type="email" value={email} disabled={readOnly} onChange={e => setEmail(e.target.value)} aria-label="Sign-in email" />
                  {!readOnly && <Btn size="sm" variant="secondary" disabled={busy === 'email' || email.trim().toLowerCase() === person.email}
                    onClick={() => run('email', () => patch({ email }), 'Sign-in email updated')}>Save</Btn>}
                </div>
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <div><div className="text-[11px] font-bold uppercase text-gray-400">Sign-in methods</div>
                  <div className="font-semibold" data-testid="signin-methods">{account.providers.length ? account.providers.map(p => p === 'google' ? 'Google' : p === 'email' ? 'Email' : p).join(', ') : 'Google (not used yet)'}</div></div>
                <div><div className="text-[11px] font-bold uppercase text-gray-400">Last sign-in</div><div className="font-semibold">{account.lastSignIn ? fmtShort(account.lastSignIn) : 'Never'}</div></div>
                <div><div className="text-[11px] font-bold uppercase text-gray-400">Account created</div><div className="font-semibold">{fmtShort(account.createdAt)}</div></div>
                <div><div className="text-[11px] font-bold uppercase text-gray-400">Sign-in</div><div className="font-semibold" style={{ color: account.bannedUntil ? '#b91c1c' : '#15803d' }}>{account.bannedUntil ? 'Blocked' : 'Allowed'}</div></div>
              </div>
              {!readOnly && (
                <Field label="Set a temporary password">
                  <div className="flex gap-2">
                    <Input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 8 characters" aria-label="Temporary password" />
                    <Btn size="sm" variant="secondary" disabled={busy === 'password' || password.length < 8}
                      onClick={async () => { if (await run('password', () => call(`/api/hr/employees/${person.id}/password`, 'POST', { password }), 'Temporary password set — share it securely.')) setPassword('') }}>Set</Btn>
                  </div>
                </Field>
              )}
            </div>
          </Section>

          {/* Onboarding */}
          <Section title="Onboarding">
            <div className="flex justify-between text-[12.5px] mb-1.5"><span className="text-gray-500">{onboarding.done} of {onboarding.total} required trainings</span>
              <span className="font-bold">{onboarding.total ? Math.round(onboarding.done / onboarding.total * 100) : 0}%</span></div>
            <ProgressBar value={onboarding.total ? Math.round(onboarding.done / onboarding.total * 100) : 0} height={6} />
            {<Link href={`/employee/admin/people/${person.id}`} className="block text-[12px] font-semibold mt-3" style={{ color: '#D42020' }}>Training details →</Link>}
          </Section>
        </div>
      </div>

      {modal === 'deactivate' && (
        <DeactivateModal person={person} onClose={() => setModal(null)}
          onConfirm={endDate => run('status', () => call(`/api/hr/employees/${person.id}/status`, 'POST', { action: 'deactivate', end_date: endDate }), `${person.name} deactivated — sign-in blocked, pending leave cancelled.`).then(ok => ok && setModal(null))} />
      )}
      {modal === 'delete' && (
        <DeleteModal person={person} onClose={() => setModal(null)} onDeleted={() => router.push('/employee/hr/employees')} />
      )}
    </div>
  )
}

// Which public holidays apply to this employee's leave.
function CountryHint({ code, saved, year, holidayCounts }: { code: string; saved: boolean; year: number; holidayCounts: Record<string, number> }) {
  const n = code ? holidayCounts[code] ?? 0 : 0
  return (
    <div className="text-[11.5px] mt-1" data-testid="country-hint" style={{ color: !code || n === 0 ? '#b45309' : '#9ca3af' }}>
      {!code ? 'Not set: public holidays aren’t excluded from this employee’s leave.'
        : n === 0 ? <>No {countryName(code)} public holidays set up for {year}. <Link href={holidaysHref(code)} className="font-semibold underline">Add holidays</Link></>
        : <>{n} {countryName(code)} public holiday{n === 1 ? '' : 's'} in {year} are excluded from leave. <Link href={holidaysHref(code)} className="font-semibold underline">View</Link></>}
      {!saved && <span className="text-gray-400"> Applies to leave filed after you save.</span>}
    </div>
  )
}

function LeaveCredits({ year, types, balances, requests, readOnly, onMsg }: {
  year: number; types: LeaveType[]; balances: LeaveBalance[]; requests: LeaveRequest[]; readOnly: boolean; onMsg: (m: Msg) => void
}) {
  const router = useRouter()
  const [editing, setEditing] = useState<string | null>(null)
  const [form, setForm] = useState({ entitled_days: '', adjustment_days: '', adjustment_note: '' })
  const [busy, setBusy] = useState(false)
  const save = async (b: LeaveBalance, t: LeaveType) => {
    setBusy(true); onMsg(null)
    try {
      await call(`/api/leave/balances/${b.id}`, 'PATCH', form)
      onMsg({ tone: 'ok', text: `${t.name} credits updated` }); setEditing(null); router.refresh()
    } catch (e) { onMsg({ tone: 'err', text: errorMessage(e) }) } finally { setBusy(false) }
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead><tr className="text-left text-[11px] uppercase tracking-wide text-gray-400 border-b border-[#e8e6e3]">
          <th className="py-2 font-bold">Type</th><th className="py-2 px-2 font-bold">Entitled</th><th className="py-2 px-2 font-bold">Adjust.</th>
          <th className="py-2 px-2 font-bold">Used</th><th className="py-2 px-2 font-bold">Pending</th><th className="py-2 px-2 font-bold">Available</th><th />
        </tr></thead>
        <tbody>
          {types.map(t => {
            const b = balances.find(x => x.leave_type_id === t.id) ?? null
            const s = summarizeBalance(t, b, requests, year)
            const isEditing = editing === t.id && b
            return (
              <tr key={t.id} className="border-b border-[#f0eeed] last:border-0 align-top" data-testid="credit-line">
                <td className="py-2.5 pr-2"><span className="inline-flex items-center gap-1.5 font-semibold"><span className="w-2 h-2 rounded-full" style={{ background: t.color }} />{t.name}</span>
                  {b?.adjustment_note && <div className="text-[11px] text-gray-400">{b.adjustment_note}</div>}
                  {isEditing && <Input className="mt-2 !text-[12.5px]" placeholder="Adjustment note" value={form.adjustment_note} onChange={e => setForm({ ...form, adjustment_note: e.target.value })} aria-label="Adjustment note" />}
                </td>
                {t.default_days == null ? (
                  <><td className="py-2.5 px-2 text-gray-400" colSpan={2}>No limit</td><td className="py-2.5 px-2">{s.used}</td><td className="py-2.5 px-2">{s.pending}</td><td className="py-2.5 px-2 text-gray-400">—</td><td /></>
                ) : isEditing ? (
                  <>
                    <td className="py-2 px-2"><Input type="number" step="0.5" min="0" className="!w-20 !px-2 !py-1" value={form.entitled_days} onChange={e => setForm({ ...form, entitled_days: e.target.value })} aria-label="Entitled days" /></td>
                    <td className="py-2 px-2"><Input type="number" step="0.5" className="!w-20 !px-2 !py-1" value={form.adjustment_days} onChange={e => setForm({ ...form, adjustment_days: e.target.value })} aria-label="Adjustment days" /></td>
                    <td className="py-2.5 px-2">{s.used}</td><td className="py-2.5 px-2">{s.pending}</td>
                    <td className="py-2.5 px-2 font-bold">{(Number(form.entitled_days) || 0) + (Number(form.adjustment_days) || 0) - s.used - s.pending}</td>
                    <td className="py-2 text-right whitespace-nowrap">
                      <button className="text-[12px] font-semibold text-gray-500 mr-2 cursor-pointer" onClick={() => setEditing(null)}>Cancel</button>
                      <Btn size="sm" disabled={busy} onClick={() => save(b, t)}>Save</Btn>
                    </td>
                  </>
                ) : (
                  <>
                    <td className="py-2.5 px-2">{b ? Number(b.entitled_days) : '—'}</td>
                    <td className="py-2.5 px-2" style={{ color: b && Number(b.adjustment_days) ? '#7c3aed' : undefined }}>{b ? (Number(b.adjustment_days) > 0 ? '+' : '') + Number(b.adjustment_days) : '—'}</td>
                    <td className="py-2.5 px-2">{s.used}</td><td className="py-2.5 px-2">{s.pending}</td>
                    <td className="py-2.5 px-2 font-bold" style={{ color: (s.available ?? 0) < 0 ? '#b91c1c' : undefined }} data-testid={`record-available-${t.code}`}>{s.available}</td>
                    <td className="py-2.5 text-right">{b && !readOnly && (
                      <button className="text-[12px] font-semibold cursor-pointer" style={{ color: '#D42020' }} data-testid={`edit-credit-${t.code}`}
                        onClick={() => { setEditing(t.id); setForm({ entitled_days: String(Number(b.entitled_days)), adjustment_days: String(Number(b.adjustment_days)), adjustment_note: b.adjustment_note ?? '' }) }}>Edit</button>
                    )}</td>
                  </>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function DeactivateModal({ person, onClose, onConfirm }: { person: Profile; onClose: () => void; onConfirm: (endDate: string) => void }) {
  const [endDate, setEndDate] = useState(todayISO())
  return (
    <Modal title={`Deactivate ${person.name}?`} subtitle="Offboarding" onClose={onClose}>
      <div className="p-7 flex flex-col gap-4 text-[13.5px]">
        <ul className="list-disc pl-5 text-gray-600 flex flex-col gap-1">
          <li>Sign-in is blocked immediately (Google and password).</li>
          <li>Pending leave and approved leave after the end date are cancelled.</li>
          <li>Their record, leave history and training history are <b>kept</b>. You can reactivate later.</li>
        </ul>
        <Field label="Last working day"><Input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} aria-label="Last working day" /></Field>
        <div className="flex justify-end gap-2.5"><Btn variant="secondary" onClick={onClose}>Cancel</Btn><Btn onClick={() => onConfirm(endDate)}>Deactivate</Btn></div>
      </div>
    </Modal>
  )
}

function DeleteModal({ person, onClose, onDeleted }: { person: Profile; onClose: () => void; onDeleted: () => void }) {
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const del = async () => {
    setBusy(true); setError(null)
    try { await call(`/api/hr/employees/${person.id}`, 'DELETE', { confirm_email: confirm }); onDeleted() }
    catch (e) { setError(errorMessage(e)); setBusy(false) }
  }
  return (
    <Modal title={`Permanently delete ${person.name}?`} subtitle="Delete employee" onClose={onClose}>
      <div className="p-7 flex flex-col gap-4 text-[13.5px]">
        <div className="rounded-lg px-3 py-2.5 text-[13px]" style={{ background: '#fef2f2', color: '#b91c1c' }}>
          This deletes the account and <b>all</b> of their records — leave history, credits, training progress and performance reviews. This can’t be undone. Employee concerns they reported or were named in are kept as HR case records.
          To keep their history, <b>deactivate</b> them instead.
        </div>
        <Field label={`Type ${person.email} to confirm`}><Input value={confirm} onChange={e => setConfirm(e.target.value)} aria-label="Confirm email" autoFocus /></Field>
        {error && <div className="text-[13px] text-red-600" role="alert">{error}</div>}
        <div className="flex justify-end gap-2.5">
          <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
          <Btn variant="danger" disabled={busy || confirm.trim().toLowerCase() !== person.email.toLowerCase()} onClick={del}>{busy ? 'Deleting…' : 'Delete permanently'}</Btn>
        </div>
      </div>
    </Modal>
  )
}
