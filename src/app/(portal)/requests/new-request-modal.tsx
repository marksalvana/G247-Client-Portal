'use client'

import { useEffect, useMemo, useState } from 'react'
import { Modal } from '@/components/ui/modal'
import { Btn } from '@/components/ui/form'
import { REQUEST_TYPE_CATALOG, getRequestType } from '@/lib/request-types'

const FILLOUT_FORM_ID = '3vpN3uiyE9us'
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
  const [type, setType]         = useState<string>(defaultType ?? '')
  const [fastTrack, setFastTrack] = useState(false)

  // Reset fast-track when the type changes (Website Change has no FT lane).
  useEffect(() => { setFastTrack(false) }, [type])

  const grouped = useMemo(() => ({
    inside:  REQUEST_TYPE_CATALOG.filter(t => t.group === 'Inside Retainer'),
    outside: REQUEST_TYPE_CATALOG.filter(t => t.group === 'Outside Retainer'),
  }), [])

  const selectedType  = getRequestType(type)
  const isWebsiteChange = type === WEBSITE_CHANGE_ID

  // Build the Fillout iframe URL with context — these flow through to
  // the form via data-fillout-inherit-parameters.
  const filloutSrc = `https://forms.fillout.com/t/${FILLOUT_FORM_ID}?type=${encodeURIComponent(type)}`
    + `&type_label=${encodeURIComponent(selectedType?.label ?? '')}`
    + `&fast_track=${fastTrack ? 'yes' : 'no'}`
    + `&company=${encodeURIComponent(company?.name ?? '')}`
    + `&user_email=${encodeURIComponent(profile?.email ?? '')}`
    + `&user_name=${encodeURIComponent(profile?.name ?? '')}`

  return (
    <Modal title="Start a Request" subtitle="New Request" onClose={onClose} width={680}>
      {!type && <Landing onPick={setType} grouped={grouped} />}

      {type && isWebsiteChange && (
        <WebsiteChangePanel company={company} onBack={() => setType('')} onClose={onClose} />
      )}

      {type && !isWebsiteChange && selectedType && (
        <BriefPanel
          typeId={type}
          fastTrack={fastTrack}
          onFastTrackChange={setFastTrack}
          filloutSrc={filloutSrc}
          onBack={() => setType('')}
          onClose={onClose}
        />
      )}
    </Modal>
  )
}

// ── Landing: 2-col pill button grid ─────────────────────────────────────────

function Landing({
  onPick,
  grouped,
}: {
  onPick: (id: string) => void
  grouped: { inside: typeof REQUEST_TYPE_CATALOG; outside: typeof REQUEST_TYPE_CATALOG }
}) {
  return (
    <div className="px-7 py-7">
      <div className="flex flex-col items-center text-center mb-6">
        <div className="w-12 h-12 rounded-full flex items-center justify-center mb-3.5"
          style={{ background: 'rgba(212,32,32,0.1)' }}>
          <span className="text-[20px]" style={{ color: '#D42020' }}>✓</span>
        </div>
        <h2 className="text-[22px] md:text-[26px] font-extrabold leading-tight" style={{ color: '#D42020' }}>
          Hello — what would you like to do today?!
        </h2>
      </div>

      <Section title="Inside Retainer">
        <ButtonGrid items={grouped.inside} onPick={onPick} />
      </Section>

      <Section title="Outside Retainer" className="mt-5">
        <ButtonGrid items={grouped.outside} onPick={onPick} />
      </Section>

      <Section title="Other" className="mt-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          <PillButton label="Website Change (BugHerd)" onClick={() => onPick(WEBSITE_CHANGE_ID)} />
        </div>
      </Section>
    </div>
  )
}

function Section({ title, className, children }: { title: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <div className="text-[10.5px] font-bold text-gray-400 uppercase tracking-[1px] mb-2">{title}</div>
      {children}
    </div>
  )
}

function ButtonGrid({ items, onPick }: { items: typeof REQUEST_TYPE_CATALOG; onPick: (id: string) => void }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
      {items.map(t => (
        <PillButton key={t.id} label={t.label} onClick={() => onPick(t.id)} />
      ))}
    </div>
  )
}

function PillButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="w-full text-white font-bold text-[14px] px-5 py-3.5 rounded-full shadow-sm transition-all hover:shadow-md hover:-translate-y-px cursor-pointer leading-tight"
      style={{ background: '#D42020' }}
    >
      {label}
    </button>
  )
}

// ── Website Change branch (BugHerd shortcut) ────────────────────────────────

function WebsiteChangePanel({ company, onBack, onClose }: {
  company: any
  onBack: () => void
  onClose: () => void
}) {
  return (
    <div className="px-7 py-6">
      <BackLink onBack={onBack} />
      <div className="bg-red-50/50 border-[1.5px] border-red-100 rounded-xl p-5 mt-2">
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
    </div>
  )
}

// ── Brief panel: turnaround + Fillout iframe ────────────────────────────────

function BriefPanel({
  typeId,
  fastTrack,
  onFastTrackChange,
  filloutSrc,
  onBack,
  onClose,
}: {
  typeId: string
  fastTrack: boolean
  onFastTrackChange: (v: boolean) => void
  filloutSrc: string
  onBack: () => void
  onClose: () => void
}) {
  return (
    <div className="px-7 py-5 flex flex-col gap-3.5">
      <BackLink onBack={onBack} />

      <label
        className="flex items-start gap-3 px-3.5 py-3 rounded-xl border-[1.5px] cursor-pointer transition-colors"
        style={fastTrack
          ? { borderColor: '#D42020', background: 'rgba(212,32,32,0.06)' }
          : { borderColor: '#e8e6e3', background: 'white' }}
      >
        <input
          type="checkbox"
          checked={fastTrack}
          onChange={e => onFastTrackChange(e.target.checked)}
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

      <TurnaroundPanel typeId={typeId} fastTrack={fastTrack} />

      <div className="rounded-xl border-[1.5px] border-[#e8e6e3] overflow-hidden">
        <iframe
          key={`${typeId}-${fastTrack}`}
          src={filloutSrc}
          title="Brief form"
          style={{ width: '100%', height: 560, border: 'none', display: 'block' }}
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>

      <div className="flex items-center justify-between pt-1">
        <a
          href={filloutSrc}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[12.5px] font-semibold text-[#D42020] hover:underline"
        >
          Open in new tab ↗
        </a>
        <Btn variant="secondary" onClick={onClose}>Close</Btn>
      </div>
    </div>
  )
}

function BackLink({ onBack }: { onBack: () => void }) {
  return (
    <button
      type="button"
      onClick={onBack}
      className="text-[12.5px] font-semibold text-gray-500 hover:text-[#D42020] cursor-pointer self-start"
    >
      ← Back to request types
    </button>
  )
}

// ── Turnaround breakdown (re-used from previous version) ────────────────────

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
        <div className="flex items-baseline gap-2">
          <span className="text-[14px] font-bold">{t.label}</span>
          <span className="text-[10.5px] font-bold uppercase tracking-[1px] text-gray-400">
            {fastTrack ? 'Fast Track' : 'Standard'}
          </span>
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
