'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Modal } from '@/components/ui/modal'
import { Btn, Field, Input, Select } from '@/components/ui/form'
import { EMPLOYMENT_TYPE_LABELS, ROLE_LABELS } from '@/lib/portal'
import { todayISO } from '@/lib/lms/shared'
import { CountrySelect } from '@/components/hr/country-select'
import type { Profile } from '@/types'

// The country most current staff are in: the likely default for a new hire.
function commonCountry(people: Profile[]) {
  const counts = new Map<string, number>()
  for (const p of people) if (p.country_code) counts.set(p.country_code, (counts.get(p.country_code) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? ''
}

export function AddEmployeeModal({ roles, managers, countriesInUse = [], onClose }: {
  roles: string[]; managers: Profile[]; countriesInUse?: string[]; onClose: () => void
}) {
  const router = useRouter()
  const [f, setF] = useState({
    name: '', email: '', job_title: '', department: '', employment_type: 'full_time', manager_id: '',
    start_date: todayISO(), role: 'employee', is_hr: false, phone: '', location: '', password: '',
    country_code: commonCountry(managers),
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (k: keyof typeof f, v: string | boolean) => setF({ ...f, [k]: v })

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null)
    const res = await fetch('/api/hr/employees', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) { setError(json.error ?? 'Could not add the employee'); setBusy(false); return }
    router.push(`/employee/hr/employees/${json.id}?created=1`)
  }

  return (
    <Modal title="Add employee" subtitle="Employee records" onClose={onClose} width={640}>
      <form onSubmit={submit} className="p-7 flex flex-col gap-4" data-testid="add-employee-form">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Field label="Full name" required><Input required value={f.name} onChange={e => set('name', e.target.value)} aria-label="Full name" /></Field>
          <Field label="Email (Google account)" required><Input required type="email" value={f.email} onChange={e => set('email', e.target.value)} placeholder="name@gmail.com" aria-label="Email" /></Field>
          <Field label="Job title"><Input value={f.job_title} onChange={e => set('job_title', e.target.value)} aria-label="Job title" /></Field>
          <Field label="Department"><Input value={f.department} onChange={e => set('department', e.target.value)} aria-label="Department" /></Field>
          <Field label="Employment type">
            <Select value={f.employment_type} onChange={e => set('employment_type', e.target.value)} aria-label="Employment type">
              {Object.entries(EMPLOYMENT_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </Field>
          <Field label="Manager">
            <Select value={f.manager_id} onChange={e => set('manager_id', e.target.value)} aria-label="Manager">
              <option value="">— None —</option>
              {managers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
            </Select>
          </Field>
          <Field label="Start date" required><Input required type="date" value={f.start_date} onChange={e => set('start_date', e.target.value)} aria-label="Start date" /></Field>
          <Field label="Role">
            <Select value={f.role} onChange={e => set('role', e.target.value)} aria-label="Role">
              {roles.map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
            </Select>
          </Field>
          <Field label="Phone"><Input value={f.phone} onChange={e => set('phone', e.target.value)} aria-label="Phone" /></Field>
          <Field label="Country">
            <CountrySelect value={f.country_code} onChange={v => set('country_code', v)} inUse={countriesInUse} aria-label="Country" />
            <div className="text-[11.5px] text-gray-400 mt-1">Decides which public holidays are excluded from their leave.</div>
          </Field>
          <Field label="Location"><Input value={f.location} onChange={e => set('location', e.target.value)} placeholder="e.g. Sydney" aria-label="Location" /></Field>
        </div>
        {f.role !== 'superadmin' && (
          <label className="flex items-start gap-2.5 text-[13.5px] cursor-pointer">
            <input type="checkbox" className="mt-1 accent-[#D42020]" checked={f.is_hr} onChange={e => set('is_hr', e.target.checked)} />
            <span><b>HR access</b><span className="block text-[12px] text-gray-400">Can manage employee records, leave and credits.</span></span>
          </label>
        )}
        <Field label="Temporary password (optional)">
          <Input type="password" value={f.password} onChange={e => set('password', e.target.value)} placeholder="Leave blank — they'll sign in with Google" aria-label="Temporary password" />
        </Field>
        <p className="text-[12px] text-gray-400 -mt-2">The account is created immediately. They can sign in with Google using this email; onboarding trainings and leave credits are set up automatically.</p>
        {error && <div className="text-[13px] text-red-600 bg-red-50 rounded-lg px-3 py-2" role="alert">{error}</div>}
        <div className="flex justify-end gap-2.5">
          <Btn type="button" variant="secondary" onClick={onClose}>Cancel</Btn>
          <Btn type="submit" disabled={busy}>{busy ? 'Adding…' : 'Add employee'}</Btn>
        </div>
      </form>
    </Modal>
  )
}
