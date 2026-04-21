'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card } from '@/components/ui/card'
import { Avatar } from '@/components/ui/avatar'
import { Modal } from '@/components/ui/modal'
import { Btn, Field, Input, Select } from '@/components/ui/form'

export function AdminSitesClient({ companies, sites }: { companies: any[]; sites: any[] }) {
  const [local, setLocal]       = useState(sites)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing]   = useState<any>(null)
  const [form, setForm]         = useState({ company_id: '', name: '', url: '', bugherd_url: '', bugherd_key: '', bugherd_project_id: '' })
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState<string | null>(null)

  const openAdd = () => {
    setEditing(null); setError(null)
    setForm({ company_id: '', name: '', url: '', bugherd_url: '', bugherd_key: '', bugherd_project_id: '' })
    setShowModal(true)
  }

  const openEdit = (s: any) => {
    setEditing(s); setError(null)
    setForm({
      company_id:         s.company_id ?? '',
      name:               s.name ?? '',
      url:                s.url ?? '',
      bugherd_url:        s.bugherd_url ?? '',
      bugherd_key:        s.bugherd_key ?? '',
      bugherd_project_id: s.bugherd_project_id ?? '',
    })
    setShowModal(true)
  }

  const handleDelete = async () => {
    if (!editing) return
    if (!confirm(`Delete site "${editing.name}"? This cannot be undone.`)) return
    setLoading(true); setError(null)
    const supabase = createClient()
    const { error: delErr } = await supabase.from('sites').delete().eq('id', editing.id)
    if (delErr) { setError(delErr.message); setLoading(false); return }
    setLocal(local.filter(s => s.id !== editing.id))
    setShowModal(false); setLoading(false)
  }

  const [showDiag, setShowDiag] = useState(false)
  const [diagLoading, setDiagLoading] = useState(false)
  const [diagProjects, setDiagProjects] = useState<any[] | null>(null)
  const [diagError, setDiagError] = useState<string | null>(null)

  const openDiag = async () => {
    setShowDiag(true); setDiagLoading(true); setDiagError(null); setDiagProjects(null)
    try {
      const res = await fetch('/api/bugherd/projects')
      const json = await res.json()
      if (!res.ok) setDiagError(json.error ?? 'Failed to load BugHerd projects')
      else setDiagProjects(json.projects ?? [])
    } catch (e: any) {
      setDiagError(e.message ?? 'Failed to load BugHerd projects')
    } finally {
      setDiagLoading(false)
    }
  }

  const grouped = companies.map(c => ({
    company: c,
    sites: local.filter(s => s.company_id === c.id),
  })).filter(g => g.sites.length > 0)

  const handleSave = async () => {
    if (!form.company_id || !form.name) return
    setLoading(true); setError(null)
    const supabase = createClient()

    try {
      if (editing) {
        const { data, error: upErr } = await supabase.from('sites').update({
          company_id:         form.company_id,
          name:               form.name,
          url:                form.url,
          bugherd_url:        form.bugherd_url,
          bugherd_key:        form.bugherd_key || null,
          bugherd_project_id: form.bugherd_project_id || null,
        }).eq('id', editing.id).select('*, companies(name,logo)').single()
        if (upErr) throw upErr
        if (data) setLocal(local.map(s => s.id === editing.id ? data : s))
      } else {
        const { data, error: insErr } = await supabase.from('sites').insert({
          company_id:         form.company_id,
          name:               form.name,
          url:                form.url,
          bugherd_url:        form.bugherd_url,
          bugherd_key:        form.bugherd_key || null,
          bugherd_project_id: form.bugherd_project_id || null,
        }).select('*, companies(name,logo)').single()
        if (insErr) throw insErr
        if (data) setLocal([...local, data])
      }
      setShowModal(false)
    } catch (e: any) {
      setError(e.message ?? 'Failed to save site')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="p-9 overflow-y-auto h-full">
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>Superadmin</div>
          <h1 className="text-2xl font-extrabold">BugHerd Sites</h1>
        </div>
        <div className="flex gap-2">
          <Btn variant="secondary" onClick={openDiag}>Test BugHerd API</Btn>
          <Btn onClick={openAdd}>+ Add Site</Btn>
        </div>
      </div>

      <div className="flex flex-col gap-6">
        {grouped.map(({ company, sites }) => (
          <div key={company.id}>
            <div className="flex items-center gap-2.5 mb-3">
              <Avatar initials={company.logo} size="sm" color="#D42020" />
              <span className="text-[15px] font-bold">{company.name}</span>
              <span className="text-[12.5px] text-gray-400">{sites.length} site{sites.length !== 1 ? 's' : ''}</span>
            </div>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3 ml-10">
              {sites.map(s => (
                <Card key={s.id} className="!p-4">
                  <div className="text-[14px] font-bold mb-1">{s.name}</div>
                  <div className="text-xs text-gray-400 mb-2.5">{s.url}</div>
                  {(s.bugherd_project_id || s.bugherd_key) && (
                    <div className="px-2.5 py-1.5 bg-[#faf9f8] rounded border border-[#e8e6e3] mb-2.5">
                      {s.bugherd_project_id && (
                        <>
                          <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-0.5">Project ID</div>
                          <div className="text-[12px] font-mono text-gray-600 mb-1.5">{s.bugherd_project_id}</div>
                        </>
                      )}
                      {s.bugherd_key && (
                        <>
                          <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-0.5">BugHerd Key</div>
                          <div className="text-[12px] font-mono text-gray-600">{s.bugherd_key}</div>
                        </>
                      )}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <a href={s.bugherd_url} target="_blank" rel="noopener noreferrer"
                      className="flex-1 py-1.5 border-[1.5px] rounded-lg text-center text-[12.5px] font-semibold no-underline hover:bg-red-50 transition-colors"
                      style={{ borderColor: '#D42020', color: '#D42020' }}>
                      Open BugHerd ↗
                    </a>
                    <Btn size="sm" variant="secondary" onClick={() => openEdit(s)}>Edit</Btn>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        ))}
        {grouped.length === 0 && (
          <div className="text-center py-16 text-gray-400">
            <div className="text-4xl opacity-20 mb-3">⬡</div>
            <div className="text-[15px] font-semibold">No sites added yet</div>
          </div>
        )}
      </div>

      {showDiag && (
        <Modal title="BugHerd projects visible to API key" subtitle="Diagnostic" onClose={() => setShowDiag(false)} width={560}>
          <div className="px-7 py-5">
            {diagLoading && <div className="text-[13px] text-gray-400">Fetching projects…</div>}
            {diagError && (
              <div className="text-[13px] text-red-600 whitespace-pre-wrap break-words bg-red-50 border border-red-200 rounded-lg p-3">{diagError}</div>
            )}
            {diagProjects && diagProjects.length === 0 && !diagError && (
              <div className="text-[13px] text-gray-400">No projects accessible with this API key. Check BUGHERD_API_KEY is correct.</div>
            )}
            {diagProjects && diagProjects.length > 0 && (
              <>
                <div className="text-[12.5px] text-gray-500 mb-3">Copy a Project ID below into the corresponding site row.</div>
                <div className="flex flex-col gap-1.5 max-h-[50vh] overflow-y-auto">
                  {diagProjects.map((p: any) => (
                    <div key={p.id} className="flex items-center gap-3 px-3 py-2 border border-[#e8e6e3] rounded-lg">
                      <span className="font-mono text-[12px] text-[#D42020] font-bold w-24">{p.id}</span>
                      <span className="text-[13.5px] font-semibold flex-1 truncate">{p.name}</span>
                      {p.organization?.name && <span className="text-[11px] text-gray-400">{p.organization.name}</span>}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </Modal>
      )}

      {showModal && (
        <Modal title={editing ? 'Edit BugHerd Site' : 'Add BugHerd Site'} subtitle="Site Management" onClose={() => setShowModal(false)} width={480}>
          <div className="px-7 py-5 flex flex-col gap-3.5">
            <Field label="Client Company">
              <Select value={form.company_id} onChange={e => setForm({ ...form, company_id: e.target.value })}>
                <option value="">Select company</option>
                {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <Field label="Site Name" required><Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Main Website" /></Field>
            <Field label="Site URL"><Input value={form.url} onChange={e => setForm({ ...form, url: e.target.value })} placeholder="https://example.com" /></Field>
            <Field label="BugHerd Project URL"><Input value={form.bugherd_url} onChange={e => setForm({ ...form, bugherd_url: e.target.value })} placeholder="https://app.bugherd.com/projects/…" /></Field>
            <Field label="BugHerd Project ID"><Input value={form.bugherd_project_id} onChange={e => setForm({ ...form, bugherd_project_id: e.target.value })} placeholder="123456" /></Field>
            <Field label="BugHerd Key (optional)"><Input value={form.bugherd_key} onChange={e => setForm({ ...form, bugherd_key: e.target.value })} placeholder="bh_xxxxx" /></Field>
            {error && <div className="text-[12.5px] text-red-600">{error}</div>}
            <div className="flex justify-between items-center gap-2.5 pt-1">
              <div>
                {editing && <Btn variant="danger" size="sm" onClick={handleDelete} disabled={loading}>Delete</Btn>}
              </div>
              <div className="flex gap-2.5">
                <Btn variant="secondary" onClick={() => setShowModal(false)}>Cancel</Btn>
                <Btn onClick={handleSave} disabled={loading}>{editing ? 'Save Changes' : 'Add Site'}</Btn>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
