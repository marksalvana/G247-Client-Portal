'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Modal } from '@/components/ui/modal'
import { Field, Input, Textarea, Select, Btn } from '@/components/ui/form'
import { REQUEST_TYPE_CATALOG, getRequestType } from '@/lib/request-types'

const WEBSITE_CHANGE_ID = 'website_change'

function days(n: number) {
  return `${n} w.d.`
}

export function NewRequestModal({ company, profile, onClose, defaultType }: {
  company: any
  profile: any
  onClose: () => void
  defaultType?: string
}) {
  const router = useRouter()
  const [type, setType]         = useState(defaultType ?? '')
  const [fastTrack, setFastTrack] = useState(false)
  const [title, setTitle]       = useState('')
  const [desc, setDesc]         = useState('')
  const [priority, setPriority] = useState('Medium')
  const [dueDate, setDueDate]   = useState('')
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState<string | null>(null)

  const selectedType = getRequestType(type)
  const isWebsiteChange = type === WEBSITE_CHANGE_ID

  // Group catalog entries for the dropdown.
  const grouped = useMemo(() => {
    const inside  = REQUEST_TYPE_CATALOG.filter(t => t.group === 'Inside Retainer')
    const outside = REQUEST_TYPE_CATALOG.filter(t => t.group === 'Outside Retainer')
    const special = REQUEST_TYPE_CATALOG.filter(t => t.group === 'Special')
    return { inside, outside, special }
  }, [])

  const handleSubmit = async () => {
    if (!type) { setError('Pick a request type'); return }
    if (!title.trim() || !desc.trim()) { setError('Title and description are required'); return }
    setLoading(true); setError(null)
    const supabase = createClient()
    const { error: insErr } = await supabase.from('requests').insert({
      company_id: company.id,
      user_id:    profile.id,
      type,
      title,
      description: desc,
      priority,
      fast_track: fastTrack,
      due_date:   dueDate || null,
    })
    if (insErr) { setError(insErr.message); setLoading(false); return }
    setLoading(false)
    router.refresh()
    onClose()
  }

  return (
    <Modal title="Start a Request" subtitle="New Request" onClose={onClose} width={620}>
      <div className="px-7 py-5 flex flex-col gap-3.5">
        {/* Type select */}
        <Field label="Request type" required>
          <Select value={type} onChange={e => setType(e.target.value)}>
            <option value="">Select request type…</option>
            <optgroup label="Inside Retainer">
              {grouped.inside.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
            </optgroup>
            <optgroup label="Outside Retainer">
              {grouped.outside.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
            </optgroup>
            <optgroup label="Other">
              {grouped.special.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
            </optgroup>
          </Select>
        </Field>

        {/* Website change → BugHerd shortcut, no brief form */}
        {isWebsiteChange && (
          <div className="bg-red-50/50 border-[1.5px] border-red-100 rounded-xl p-5">
            <div className="font-bold text-[15px] mb-2">Website changes via BugHerd</div>
            <p className="text-[13.5px] text-gray-500 mb-4 leading-relaxed">Select a site to open BugHerd and tag changes directly on your website.</p>
            {(company.sites ?? []).length === 0 && (
              <div className="text-[13px] text-gray-400 italic">No BugHerd sites linked to this company yet.</div>
            )}
            {(company.sites ?? []).map((s: any) => (
              <a key={s.id} href={s.bugherd_url} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-[#D42020] text-white font-semibold text-[13.5px] mb-2 hover:bg-[#b01818] transition-colors no-underline">
                <span>⬡</span> {s.name} <span className="ml-auto opacity-70 text-xs">↗</span>
              </a>
            ))}
            <div className="flex justify-end pt-1">
              <Btn variant="secondary" onClick={onClose}>Close</Btn>
            </div>
          </div>
        )}

        {/* Brief fields for everything except website change */}
        {!isWebsiteChange && type && selectedType && (
          <>
            {/* Fast track toggle */}
            <label
              className="flex items-start gap-3 px-3.5 py-3 rounded-xl border-[1.5px] cursor-pointer transition-colors"
              style={fastTrack
                ? { borderColor: '#D42020', background: 'rgba(212,32,32,0.06)' }
                : { borderColor: '#e8e6e3', background: 'white' }}
            >
              <input
                type="checkbox"
                checked={fastTrack}
                onChange={e => setFastTrack(e.target.checked)}
                className="mt-0.5 accent-[#D42020] w-4 h-4 cursor-pointer"
              />
              <div>
                <div className="text-[13.5px] font-bold" style={fastTrack ? { color: '#D42020' } : undefined}>
                  ⚡ Fast Track this request
                </div>
                <div className="text-[12px] text-gray-500 leading-snug mt-0.5">
                  Requires pre-approval from Christine. Target mix is &gt; 80% Standard / &lt; 20% Fast Track.
                </div>
              </div>
            </label>

            {/* Turnaround panel */}
            <TurnaroundPanel typeId={type} fastTrack={fastTrack} />

            <Field label="Title" required>
              <Input value={title} onChange={e => setTitle(e.target.value)} placeholder="Brief, clear title" />
            </Field>
            <Field label="Description" required>
              <Textarea value={desc} onChange={e => setDesc(e.target.value)} placeholder="Describe what you need…" rows={4} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Priority">
                <Select value={priority} onChange={e => setPriority(e.target.value)}>
                  {['High','Medium','Low'].map(o => <option key={o} value={o}>{o}</option>)}
                </Select>
              </Field>
              <Field label="Desired Due Date">
                <Input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} />
              </Field>
            </div>

            {error && <div className="text-[12.5px] text-red-600">{error}</div>}

            <div className="flex justify-end gap-2.5 pt-1">
              <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
              <Btn onClick={handleSubmit} disabled={loading || !title.trim() || !desc.trim()}>
                {loading ? 'Submitting…' : 'Submit Request'}
              </Btn>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}

function TurnaroundPanel({ typeId, fastTrack }: { typeId: string; fastTrack: boolean }) {
  const t = getRequestType(typeId)
  if (!t) return null
  const lane = fastTrack ? 'fastTrack' : 'standard'
  const accent = fastTrack ? '#D42020' : '#1a1a1a'
  const initial = t.initialBuild[lane]
  const approval = t.approval ? t.approval[lane] : null
  const amends = t.amendsBuild[lane]
  const formal = t.formalApproval
  const overall = t.overall[lane]

  return (
    <div className="rounded-xl border-[1.5px] border-[#e8e6e3] overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5" style={{ background: '#faf9f8' }}>
        <div className="text-[11.5px] font-bold uppercase tracking-[1px] text-gray-500">
          {fastTrack ? 'Fast Track turnaround' : 'Standard turnaround'}
        </div>
        <div className="text-[13px] font-extrabold" style={{ color: accent }}>
          ~{days(overall)} overall
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#e8e6e3] text-[12px]">
        <Cell label="G247 initial build" value={days(initial)} />
        {approval !== null
          ? <Cell label="iNova approval" value={days(approval)} />
          : <Cell label="iNova approval" value="—" muted />}
        <Cell label={`G247 amends (${t.amendCycles} cycle${t.amendCycles === 1 ? '' : 's'})`} value={amends > 0 ? `${days(amends)} ea` : '—'} />
        {formal !== null
          ? <Cell label="iNova formal approval" value={days(formal)} />
          : <Cell label="iNova formal approval" value="—" muted />}
      </div>
      <div className="px-4 py-2 text-[11.5px] text-gray-400" style={{ background: '#faf9f8' }}>
        Working days. Amends after v0 are 2 w.d. Standard / &lt; 24 hr Fast Track.
      </div>
    </div>
  )
}

function Cell({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="px-4 py-3">
      <div className="text-[10.5px] font-bold text-gray-400 uppercase tracking-wide mb-1 leading-tight">{label}</div>
      <div className={`text-[13px] font-bold ${muted ? 'text-gray-300' : ''}`}>{value}</div>
    </div>
  )
}
