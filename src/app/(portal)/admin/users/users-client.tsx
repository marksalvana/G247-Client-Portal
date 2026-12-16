'use client'

import { useState } from 'react'
import { Card } from '@/components/ui/card'
import { Avatar } from '@/components/ui/avatar'
import { Modal } from '@/components/ui/modal'
import { Btn, Field, Input, Select } from '@/components/ui/form'
import { getInitials } from '@/lib/utils'

const ROLE_LABELS: Record<string, string> = {
  superadmin:   'Super Admin',
  pm:           'Project Manager',
  client_admin: 'Client Admin',
  client_user:  'Client User',
  employee:     'Employee',
}

const ROLE_COLORS: Record<string, string> = {
  superadmin:   '#D42020',
  pm:           '#2563eb',
  client_admin: '#7c3aed',
  client_user:  '#22a861',
  employee:     '#0284c7',
}

const FILTERS = [
  ['all',          'All'],
  ['superadmin',   'Super Admin'],
  ['pm',           'Project Managers'],
  ['client_admin', 'Client Admins'],
  ['client_user',  'Client Users'],
  ['employee',     'Employees'],
]

export function UsersClient({ users, companies }: { users: any[]; companies: any[] }) {
  const [local, setLocal]       = useState(users)
  const [filter, setFilter]     = useState('all')
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing]   = useState<any>(null)
  const [form, setForm]         = useState({ name: '', email: '', password: '', role: 'client_user', company_id: '' })
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState('')

  const filtered = filter === 'all' ? local : local.filter(u => u.role === filter)

  const openAdd = () => {
    setEditing(null); setError('')
    setForm({ name: '', email: '', password: '', role: 'client_user', company_id: '' })
    setShowModal(true)
  }

  const openEdit = (u: any) => {
    setEditing(u); setError('')
    setForm({ name: u.name ?? '', email: u.email ?? '', password: '', role: u.role ?? 'client_user', company_id: u.company_id ?? '' })
    setShowModal(true)
  }

  const handleSave = async () => {
    if (editing) {
      setError(''); setLoading(true)
      const payload: any = { name: form.name, role: form.role, company_id: form.company_id || null }
      if (form.password) payload.password = form.password
      const res = await fetch(`/api/admin/users/${editing.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!res.ok) { setError(json.error ?? 'Failed to update user.'); setLoading(false); return }
      setLocal(local.map(u => u.id === editing.id ? { ...u, ...json.user, avatar_initials: getInitials(json.user.name ?? form.name) } : u))
      setShowModal(false); setLoading(false)
      return
    }

    if (!form.name || !form.email || !form.password) return
    setError(''); setLoading(true)

    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    const json = await res.json()

    if (!res.ok) {
      setError(json.error ?? 'Failed to create user.')
      setLoading(false)
      return
    }

    const newProfile = {
      id:               json.user.id,
      email:            form.email,
      name:             form.name,
      role:             form.role,
      company_id:       form.company_id || null,
      avatar_initials:  getInitials(form.name),
    }
    setLocal([...local, newProfile])
    setShowModal(false)
    setLoading(false)
  }

  const handleDelete = async () => {
    if (!editing) return
    if (!confirm(`Delete ${editing.name}? This removes their login and cannot be undone.`)) return
    setError(''); setLoading(true)
    const res = await fetch(`/api/admin/users/${editing.id}`, { method: 'DELETE' })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) { setError(json.error ?? 'Failed to delete user.'); setLoading(false); return }
    setLocal(local.filter(u => u.id !== editing.id))
    setShowModal(false); setLoading(false)
  }

  return (
    <div className="p-9 overflow-y-auto h-full">
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>Superadmin</div>
          <h1 className="text-2xl font-extrabold">Users</h1>
        </div>
        <Btn onClick={openAdd}>+ Add User</Btn>
      </div>

      <div className="flex gap-2 mb-5 flex-wrap">
        {FILTERS.map(([val, label]) => (
          <button key={val} onClick={() => setFilter(val)}
            className={`px-3.5 py-1.5 rounded-full border-[1.5px] text-[12.5px] font-semibold cursor-pointer transition-colors ${
              filter === val ? 'text-white border-[#D42020]' : 'border-[#e8e6e3] text-gray-500 bg-white'
            }`}
            style={filter === val ? { background: '#D42020' } : {}}>
            {label}
          </button>
        ))}
      </div>

      <Card className="!p-0 overflow-hidden">
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-[#faf9f8]">
              {['User','Email','Role','Company',''].map(h => (
                <th key={h} className="px-4 py-3 text-left text-[11px] font-bold text-gray-400 uppercase tracking-[0.8px] border-b border-[#e8e6e3]">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((u, i) => {
              const co = u.company_id ? companies.find(c => c.id === u.company_id) : null
              return (
                <tr key={u.id} className={i < filtered.length - 1 ? 'border-b border-[#e8e6e3]' : ''}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar initials={u.avatar_initials} size="sm" color={ROLE_COLORS[u.role]} />
                      <span className="text-[13.5px] font-semibold">{u.name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-[13px] text-gray-400">{u.email}</td>
                  <td className="px-4 py-3">
                    <span className="text-[11.5px] font-bold px-2.5 py-0.5 rounded-full" style={{ background: ROLE_COLORS[u.role] + '18', color: ROLE_COLORS[u.role] }}>
                      {ROLE_LABELS[u.role]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[13px] text-gray-400">{co?.name ?? '—'}</td>
                  <td className="px-4 py-3"><Btn size="sm" variant="secondary" onClick={() => openEdit(u)}>Edit</Btn></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </Card>

      {showModal && (
        <Modal title={editing ? 'Edit User' : 'Add User'} subtitle="User Management" onClose={() => setShowModal(false)} width={460}>
          <div className="px-7 py-5 flex flex-col gap-3.5">
            <Field label="Full Name" required><Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Jane Smith" /></Field>
            <Field label="Email" required>
              <Input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="jane@example.com" disabled={!!editing} />
            </Field>
            <Field label={editing ? 'New Password (leave blank to keep current)' : 'Password'} required={!editing}>
              <Input type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} placeholder={editing ? 'Only fill to reset' : 'Temporary password'} />
            </Field>
            <Field label="Role">
              <Select value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>
                <option value="superadmin">Super Admin</option>
                <option value="pm">Project Manager</option>
                <option value="client_admin">Client Admin</option>
                <option value="client_user">Client User</option>
                <option value="employee">Employee (Employee Portal only)</option>
              </Select>
            </Field>
            {(form.role === 'client_admin' || form.role === 'client_user') && (
              <Field label="Company">
                <Select value={form.company_id} onChange={e => setForm({ ...form, company_id: e.target.value })}>
                  <option value="">Select company</option>
                  {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </Field>
            )}
            {error && <div className="text-[13px] text-red-500 bg-red-50 rounded-lg px-3 py-2">{error}</div>}
            <div className="flex justify-between items-center gap-2.5 pt-1">
              <div>
                {editing && <Btn variant="danger" size="sm" onClick={handleDelete} disabled={loading}>Delete</Btn>}
              </div>
              <div className="flex gap-2.5">
                <Btn variant="secondary" onClick={() => setShowModal(false)}>Cancel</Btn>
                <Btn onClick={handleSave} disabled={loading}>{editing ? 'Save Changes' : 'Add User'}</Btn>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
