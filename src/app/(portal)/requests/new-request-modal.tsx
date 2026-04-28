'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Modal } from '@/components/ui/modal'
import { Field, Input, Textarea, Select, Btn } from '@/components/ui/form'

const FILLOUT_FORM_ID = 'wLhkQm3Y7vus'
const FILLOUT_CATEGORY = 'Advertising & Collateral'

// Try every known Fillout JS hook, then fall back to clicking the inner
// button that the embed script renders inside our trigger div. We do this
// inside a short retry loop because the embed script attaches to new
// elements asynchronously via a MutationObserver.
function launchFilloutPopup(root: HTMLElement, attempt = 0) {
  const w = window as any
  const api = w?.Fillout ?? w?.fillout
  if (api && typeof api.openPopup === 'function') {
    try {
      api.openPopup({ id: FILLOUT_FORM_ID, size: 'medium', inheritParameters: true })
      return
    } catch { /* fall through to DOM-click fallback */ }
  }
  const btn = root.querySelector('button, a[role="button"]') as HTMLElement | null
  if (btn) { btn.click(); return }
  if (attempt >= 30) return
  setTimeout(() => launchFilloutPopup(root, attempt + 1), 150)
}

const REQUEST_TYPES = [
  { id: 'new_project',    label: 'New Project / Brief', icon: '◆' },
  { id: 'website_change', label: 'Website Change',      icon: '⬡' },
  { id: 'email_brief',    label: 'Email Briefing',       icon: '◉' },
  { id: 'fast_track',     label: 'Fast Track',           icon: '▲' },
] as const

export function NewRequestModal({ company, profile, onClose, defaultType }: {
  company: any
  profile: any
  onClose: () => void
  defaultType?: string
}) {
  const router = useRouter()
  const [type, setType]     = useState(defaultType ?? 'new_project')
  const [title, setTitle]   = useState('')
  const [desc, setDesc]     = useState('')
  const [priority, setPriority] = useState('Medium')
  const [category, setCategory] = useState('')
  const [dueDate, setDueDate]   = useState('')
  const [loading, setLoading]   = useState(false)
  const filloutTriggerRef = useRef<HTMLDivElement>(null)

  const handleCategoryChange = (value: string) => {
    setCategory(value)
  }

  // Auto-launch the Fillout popup once the embed-wired button is in the DOM.
  useEffect(() => {
    if (category !== FILLOUT_CATEGORY) return
    if (!filloutTriggerRef.current) return
    launchFilloutPopup(filloutTriggerRef.current)
  }, [category])

  const handleSubmit = async () => {
    if (!title.trim() || !desc.trim()) return
    setLoading(true)
    const supabase = createClient()
    await supabase.from('requests').insert({
      company_id: company.id,
      user_id:    profile.id,
      type,
      title,
      description: desc,
      priority,
      category:   category || null,
      due_date:   dueDate || null,
    })
    setLoading(false)
    router.refresh()
    onClose()
  }

  return (
    <Modal title="Start a Request" subtitle="New Request" onClose={onClose} width={560}>
      {/* Type selector */}
      <div className="px-7 py-4 border-b border-[#e8e6e3]">
        <div className="flex gap-2 flex-wrap">
          {REQUEST_TYPES.map(t => (
            <button key={t.id} onClick={() => setType(t.id)}
              className={`px-3.5 py-1.5 rounded-lg border-[1.5px] text-[13px] font-semibold cursor-pointer transition-colors ${
                type === t.id ? 'border-[#D42020] text-[#D42020] bg-red-50' : 'border-[#e8e6e3] text-gray-500 bg-white hover:border-gray-300'
              }`}>
              {t.icon} {t.label}
            </button>
          ))}
        </div>
      </div>

      {type === 'website_change' ? (
        <div className="px-7 py-6">
          <div className="bg-red-50/50 border-[1.5px] border-red-100 rounded-xl p-5">
            <div className="font-bold text-[15px] mb-2">Website changes via BugHerd</div>
            <p className="text-[13.5px] text-gray-500 mb-4 leading-relaxed">Select a site to open BugHerd and tag changes directly on your website.</p>
            {(company.sites ?? []).map((s: any) => (
              <a key={s.id} href={s.bugherd_url} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-[#D42020] text-white font-semibold text-[13.5px] mb-2 hover:bg-[#b01818] transition-colors no-underline">
                <span>⬡</span> {s.name} <span className="ml-auto opacity-70 text-xs">↗</span>
              </a>
            ))}
          </div>
        </div>
      ) : (
        <div className="px-7 py-5 flex flex-col gap-3.5">
          <Field label="Title" required>
            <Input value={title} onChange={e => setTitle(e.target.value)} placeholder="Brief, clear title" />
          </Field>
          {type === 'new_project' && (
            <Field label="Category">
              <Select value={category} onChange={e => handleCategoryChange(e.target.value)}>
                <option value="">Select category</option>
                {['Packaging','Point of Sale','Digital','Advertising & Collateral','Other'].map(o => <option key={o} value={o}>{o}</option>)}
              </Select>
            </Field>
          )}

          {category === FILLOUT_CATEGORY && type === 'new_project' && (
            <div className="bg-red-50/50 border-[1.5px] border-red-100 rounded-xl p-5 mt-1">
              <div className="font-bold text-[15px] mb-1.5">Advertising & Collateral brief</div>
              <p className="text-[13px] text-gray-500 mb-3.5 leading-relaxed">
                This category uses our detailed brief form. It should have opened automatically — if not, click the button below.
              </p>
              <div
                ref={filloutTriggerRef}
                data-fillout-id={FILLOUT_FORM_ID}
                data-fillout-embed-type="popup"
                data-fillout-dynamic-resize
                data-fillout-button-color="#D42020"
                data-fillout-inherit-parameters
                data-fillout-popup-size="medium"
              />
            </div>
          )}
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
          {type === 'fast_track' && (
            <div className="bg-amber-50 border-[1.5px] border-amber-200 rounded-lg px-3 py-2.5 text-[13px] text-amber-800">
              ⚡ Fast Track requests carry a 20% surcharge. Typical turnaround: 24–48 hours, subject to PM approval.
            </div>
          )}
          <div className="flex justify-end gap-2.5 pt-1">
            <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
            <Btn onClick={handleSubmit} disabled={loading || !title.trim()}>
              {loading ? 'Submitting…' : 'Submit Request'}
            </Btn>
          </div>
        </div>
      )}
    </Modal>
  )
}
