'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Card } from '@/components/ui/card'
import { StatusBadge } from '@/components/ui/badge'
import { Avatar } from '@/components/ui/avatar'
import { Modal } from '@/components/ui/modal'
import { Btn, Field, Input, Select, EmptyState } from '@/components/ui/form'
import { formatDate, getInitials } from '@/lib/utils'

export function CompaniesClient({ companies, pms, companyPms }: {
  companies: any[]
  pms: any[]
  companyPms: any[]
}) {
  const router = useRouter()
  const [local, setLocal] = useState(companies)
  const [localCompanyPms, setLocalCompanyPms] = useState(companyPms)
  const [selected, setSelected] = useState<string | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<any>(null)
  const [form, setForm] = useState({ name: '', industry: '', monday_board_id: '', pm_id: '', retainer_hours_annual: '', retainer_hours_mtd_target: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const selectedCompany = selected ? local.find(c => c.id === selected) : null
  const getPMs = (companyId: string) => localCompanyPms.filter(cp => cp.company_id === companyId).map(cp => pms.find(p => p.id === cp.user_id)).filter(Boolean)

  const openAdd = () => {
    setForm({ name: '', industry: '', monday_board_id: '', pm_id: '', retainer_hours_annual: '', retainer_hours_mtd_target: '' })
    setEditing(null); setError(null); setShowModal(true)
  }
  const openEdit = (c: any) => {
    const currentPm = localCompanyPms.find(cp => cp.company_id === c.id)?.user_id ?? ''
    setForm({
      name: c.name,
      industry: c.industry,
      monday_board_id: c.monday_board_id ?? '',
      pm_id: currentPm,
      retainer_hours_annual:     c.retainer_hours_annual     != null ? String(c.retainer_hours_annual)     : '',
      retainer_hours_mtd_target: c.retainer_hours_mtd_target != null ? String(c.retainer_hours_mtd_target) : '',
    })
    setEditing(c); setError(null); setShowModal(true)
  }

  const parseHours = (s: string): number | null => {
    if (!s.trim()) return null
    const n = Number(s)
    return Number.isFinite(n) ? n : null
  }

  const handleSave = async () => {
    if (!form.name.trim()) return
    setLoading(true); setError(null)
    const supabase = createClient()

    try {
      const retainerAnnual = parseHours(form.retainer_hours_annual)
      const retainerMtd    = parseHours(form.retainer_hours_mtd_target)
      const newBoardId     = form.monday_board_id || null

      // Detect a board switch so we know to wipe + re-sync afterwards.
      const oldBoardId   = editing ? (editing.monday_board_id ?? null) : null
      const boardChanged = !!editing && oldBoardId !== newBoardId

      let companyId: string
      if (editing) {
        const { data, error } = await supabase
          .from('companies')
          .update({
            name: form.name,
            industry: form.industry,
            monday_board_id: newBoardId,
            retainer_hours_annual:     retainerAnnual,
            retainer_hours_mtd_target: retainerMtd,
          })
          .eq('id', editing.id).select().single()
        if (error) throw error
        companyId = editing.id
        if (data) setLocal(local.map(c => c.id === editing.id ? { ...c, ...data } : c))
      } else {
        const { data, error } = await supabase
          .from('companies')
          .insert({
            name: form.name,
            industry: form.industry,
            logo: getInitials(form.name),
            monday_board_id: newBoardId,
            retainer_hours_annual:     retainerAnnual,
            retainer_hours_mtd_target: retainerMtd,
          })
          .select().single()
        if (error) throw error
        companyId = data.id
        setLocal([...local, { ...data, sites: [] }])
      }

      // Replace PM assignment for this company (0 or 1 row in company_pms)
      const { error: delErr } = await supabase.from('company_pms').delete().eq('company_id', companyId)
      if (delErr) throw delErr

      if (form.pm_id) {
        const { error: insErr } = await supabase.from('company_pms').insert({ company_id: companyId, user_id: form.pm_id })
        if (insErr) throw insErr
      }
      setLocalCompanyPms([
        ...localCompanyPms.filter(cp => cp.company_id !== companyId),
        ...(form.pm_id ? [{ company_id: companyId, user_id: form.pm_id }] : []),
      ])

      // Cascade the PM to every project under this company so the PM owns the boards.
      const { error: projErr } = await supabase
        .from('projects')
        .update({ pm_id: form.pm_id || null })
        .eq('company_id', companyId)
      if (projErr) throw projErr

      // Board switch: wipe stale projects (tasks/comments cascade) and trigger
      // a fresh sync against the new board so the dashboard isn't left with
      // data from the previous board.
      if (boardChanged) {
        const { error: wipeErr } = await supabase
          .from('projects')
          .delete()
          .eq('company_id', companyId)
        if (wipeErr) throw wipeErr

        if (newBoardId) {
          // Fire-and-forget — the sync runs server-side and may take 30-60s.
          // We don't block the modal close on it; the user can refresh after.
          fetch(`/api/sync/monday/${companyId}`, { method: 'POST' }).catch(() => {})
        }
      }

      setShowModal(false)
      router.refresh()
    } catch (e: any) {
      setError(e.message ?? 'Failed to save company')
    } finally {
      setLoading(false)
    }
  }

  const toggleStatus = async (id: string, current: string) => {
    const newStatus = current === 'active' ? 'inactive' : 'active'
    const supabase = createClient()
    await supabase.from('companies').update({ status: newStatus }).eq('id', id)
    setLocal(local.map(c => c.id === id ? { ...c, status: newStatus } : c))
  }

  return (
    <div className="p-9 overflow-y-auto h-full">
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>Superadmin</div>
          <h1 className="text-2xl font-extrabold">Client Companies</h1>
        </div>
        <Btn onClick={openAdd}>+ Add Company</Btn>
      </div>

      <div className={`grid gap-5 ${selected ? 'grid-cols-[1fr_360px]' : 'grid-cols-1'}`}>
        <div className="flex flex-col gap-3">
          {local.map(c => {
            const cPMs = getPMs(c.id)
            const isSelected = selected === c.id
            return (
              <Card key={c.id} onClick={() => setSelected(isSelected ? null : c.id)}
                className={isSelected ? '!border-[1.5px] !border-[#D42020] !bg-red-50/30' : ''}>
                <div className="flex items-start gap-3.5">
                  <Avatar initials={c.logo} size="lg" color={c.status === 'inactive' ? '#ccc' : '#D42020'} />
                  <div className="flex-1">
                    <div className="flex items-center gap-2.5 mb-1">
                      <span className="text-[16px] font-bold">{c.name}</span>
                      <StatusBadge status={c.status} />
                    </div>
                    <div className="text-[12.5px] text-gray-400 mb-2.5">{c.industry} · Since {formatDate(c.created_at, { month: 'short', year: 'numeric' })}</div>
                    <div className="flex gap-5 text-[12.5px]">
                      <span><strong>{c.sites?.length ?? 0}</strong> sites</span>
                      <span><strong>{cPMs.length}</strong> PM{cPMs.length !== 1 ? 's' : ''}: {cPMs.map((p: any) => p.name.split(' ')[0]).join(', ') || '—'}</span>
                      {c.monday_board_id && <span className="text-gray-400 font-mono text-[11px]">{c.monday_board_id}</span>}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Btn size="sm" variant="secondary" onClick={e => { e.stopPropagation(); openEdit(c) }}>Edit</Btn>
                    <Btn size="sm" variant={c.status === 'active' ? 'danger' : 'success'} onClick={e => { e.stopPropagation(); toggleStatus(c.id, c.status) }}>
                      {c.status === 'active' ? 'Deactivate' : 'Activate'}
                    </Btn>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>

        {selectedCompany && (
          <Card className="self-start sticky top-0">
            <div className="flex items-center gap-3 mb-5 pb-4 border-b border-[#e8e6e3]">
              <Avatar initials={selectedCompany.logo} size="lg" color="#D42020" />
              <div>
                <div className="text-[16px] font-bold">{selectedCompany.name}</div>
                <div className="text-xs text-gray-400">{selectedCompany.industry}</div>
              </div>
            </div>
            <div className="mb-4">
              <div className="text-[11px] font-bold text-gray-400 uppercase tracking-wide mb-2">Project Managers</div>
              {getPMs(selectedCompany.id).length === 0 ? <div className="text-[13px] text-gray-400">None assigned</div> :
                getPMs(selectedCompany.id).map((pm: any) => (
                  <div key={pm.id} className="flex items-center gap-2 mb-1.5">
                    <Avatar initials={pm.avatar_initials} size="sm" color="#2563eb" />
                    <div className="text-[13px]">{pm.name}</div>
                  </div>
                ))
              }
            </div>
            <div className="mb-4">
              <div className="text-[11px] font-bold text-gray-400 uppercase tracking-wide mb-2">BugHerd Sites</div>
              {(selectedCompany.sites ?? []).length === 0 ? <div className="text-[13px] text-gray-400">No sites connected</div> :
                selectedCompany.sites.map((s: any) => (
                  <div key={s.id} className="px-2.5 py-2 bg-[#faf9f8] rounded-lg border border-[#e8e6e3] mb-1.5">
                    <div className="text-[13px] font-semibold mb-0.5">{s.name}</div>
                    <div className="text-[11.5px] text-gray-400 mb-1">{s.url}</div>
                    <a href={s.bugherd_url} target="_blank" rel="noopener noreferrer" className="text-[11.5px] font-semibold no-underline" style={{ color: '#D42020' }}>Open BugHerd ↗</a>
                  </div>
                ))
              }
            </div>
            <div>
              <div className="text-[11px] font-bold text-gray-400 uppercase tracking-wide mb-2">Monday.com Board</div>
              <div className="text-[13px] font-mono text-gray-400 bg-[#faf9f8] rounded-lg px-2.5 py-2 border border-[#e8e6e3]">
                {selectedCompany.monday_board_id || 'Not connected'}
              </div>
            </div>
          </Card>
        )}
      </div>

      {showModal && (
        <Modal title={editing ? 'Edit Company' : 'Add Company'} subtitle="Client Management" onClose={() => setShowModal(false)} width={480}>
          <div className="px-7 py-5 flex flex-col gap-4">
            <Field label="Company Name" required><Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Acme Corporation" /></Field>
            <Field label="Industry"><Input value={form.industry} onChange={e => setForm({ ...form, industry: e.target.value })} placeholder="FMCG, Health & Wellness…" /></Field>
            <Field label="Monday.com Board ID">
              <Input value={form.monday_board_id} onChange={e => setForm({ ...form, monday_board_id: e.target.value })} placeholder="1234567890" />
              {editing && (editing.monday_board_id ?? '') !== form.monday_board_id && (
                <div className="text-[11.5px] text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2 py-1.5 mt-1.5">
                  ⚠ Changing the board will delete every existing project under this company and pull a fresh set from the new board on save.
                </div>
              )}
            </Field>
            <Field label="Project Manager">
              <Select value={form.pm_id} onChange={e => setForm({ ...form, pm_id: e.target.value })}>
                <option value="">Unassigned</option>
                {pms.map(pm => (
                  <option key={pm.id} value={pm.id}>{pm.name}</option>
                ))}
              </Select>
              <div className="text-[11.5px] text-gray-400 mt-1.5">Assigned to this company and all of its Monday.com projects.</div>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Retainer hours (annual)">
                <Input
                  type="number"
                  step="0.1"
                  value={form.retainer_hours_annual}
                  onChange={e => setForm({ ...form, retainer_hours_annual: e.target.value })}
                  placeholder="820"
                />
              </Field>
              <Field label="Retainer hours (target this month)">
                <Input
                  type="number"
                  step="0.1"
                  value={form.retainer_hours_mtd_target}
                  onChange={e => setForm({ ...form, retainer_hours_mtd_target: e.target.value })}
                  placeholder="622.6"
                />
              </Field>
            </div>
            <div className="text-[11.5px] text-gray-400 -mt-1">Drives the Retainer Dashboard widget. Leave blank to hide it for this company.</div>
            {error && <div className="text-[12.5px] text-red-600">{error}</div>}
            <div className="flex justify-end gap-2.5 pt-1">
              <Btn variant="secondary" onClick={() => setShowModal(false)}>Cancel</Btn>
              <Btn onClick={handleSave} disabled={loading}>{editing ? 'Save Changes' : 'Add Company'}</Btn>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
