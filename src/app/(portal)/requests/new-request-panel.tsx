'use client'

import { useEffect, useMemo, useState } from 'react'
import { Btn } from '@/components/ui/form'
import {
  REQUEST_TYPE_CATALOG,
  getRequestType,
  getChildren,
  getRootsByGroup,
  resolveTiming,
} from '@/lib/request-types'
import { BriefAssistant } from './brief-assistant'

const FILLOUT_FORM_ID = '3vpN3uiyE9us'
const WEBSITE_CHANGE_ID = 'website_change'

// Only request types in this set are clickable. Everything else is rendered
// muted with a "Coming soon" pill until iNova hands us the Fillout form for
// that service. Add the id here to re-enable a button.
const ENABLED_IDS = new Set<string>([
  'cat_ads',
])

function days(n: number) {
  return `${n} w.d.`
}

export function NewRequestPanel({ company, profile, defaultType }: {
  company: any
  profile: any
  defaultType?: string
}) {
  const [type, setType]           = useState<string>(defaultType ?? '')
  const [fastTrack, setFastTrack] = useState(false)

  // Reset fast-track when the type changes (Website Change has no FT lane).
  useEffect(() => { setFastTrack(false) }, [type])

  const roots = useMemo(() => getRootsByGroup(), [])

  const node              = getRequestType(type)
  const isCategory        = !!node?.hasChildren
  const isWebsiteChange   = type === WEBSITE_CHANGE_ID
  const isLeafType        = !!node && !isCategory && !isWebsiteChange

  // For Fillout we want the effective leaf timing, which may inherit from
  // the parent (sub-items of Social Media don't override the parent timing).
  const timing = isLeafType ? resolveTiming(type) : null

  const filloutSrc = isLeafType ? buildFilloutSrc({
    typeId: type,
    typeLabel: node?.label ?? '',
    fastTrack,
    company,
    profile,
  }) : null

  return (
    <div className="flex flex-col gap-4">
      {!type && <Landing onPick={setType} roots={roots} />}

      {isCategory && node && (
        <SubGrid
          parent={node}
          onPick={setType}
          onBack={() => setType('')}
        />
      )}

      {isWebsiteChange && (
        <WebsiteChangePanel company={company} onBack={() => setType('')} />
      )}

      {isLeafType && timing && (
        <BriefPanel
          typeId={type}
          typeLabel={node!.label}
          fastTrack={fastTrack}
          onFastTrackChange={setFastTrack}
          timing={timing}
          filloutSrc={filloutSrc!}
          onBack={() => setType(node?.parentId ?? '')}
          parentLabel={node?.parentId ? getRequestType(node.parentId)?.label ?? null : null}
        />
      )}
    </div>
  )
}

function buildFilloutSrc({
  typeId, typeLabel, fastTrack, company, profile,
}: {
  typeId: string
  typeLabel: string
  fastTrack: boolean
  company: any
  profile: any
}) {
  return `https://forms.fillout.com/t/${FILLOUT_FORM_ID}?type=${encodeURIComponent(typeId)}`
    + `&type_label=${encodeURIComponent(typeLabel)}`
    + `&fast_track=${fastTrack ? 'yes' : 'no'}`
    + `&company=${encodeURIComponent(company?.name ?? '')}`
    + `&user_email=${encodeURIComponent(profile?.email ?? '')}`
    + `&user_name=${encodeURIComponent(profile?.name ?? '')}`
}

// ── Landing: 3 sections of pill buttons ─────────────────────────────────────

function Landing({
  onPick,
  roots,
}: {
  onPick: (id: string) => void
  roots: ReturnType<typeof getRootsByGroup>
}) {
  return (
    <div>
      {/* <div className="flex flex-col items-center text-center mb-6">
        <div className="w-12 h-12 rounded-full flex items-center justify-center mb-3.5"
          style={{ background: 'rgba(212,32,32,0.1)' }}>
          <span className="text-[20px]" style={{ color: '#D42020' }}>✓</span>
        </div>
        <h2 className="text-[22px] md:text-[26px] font-extrabold leading-tight" style={{ color: '#D42020' }}>
          What would you like to do today?
        </h2>
        <p className="text-[13.5px] text-gray-500 mt-1.5">Pick a request type to see the turnaround and start the brief.</p>
      </div> */}

      <Section title="Inside Retainer">
        <ButtonGrid items={roots.inside} onPick={onPick} />
      </Section>

      <Section title="Outside Retainer" className="mt-5">
        <ButtonGrid items={roots.outside} onPick={onPick} />
      </Section>

      {roots.special.length > 0 && (
        <Section title="Other" className="mt-5">
          <ButtonGrid items={roots.special} onPick={onPick} />
        </Section>
      )}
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
        <PillButton
          key={t.id}
          label={t.label}
          onClick={() => onPick(t.id)}
          chevron={t.hasChildren}
          disabled={!ENABLED_IDS.has(t.id)}
        />
      ))}
    </div>
  )
}

function PillButton({ label, onClick, chevron, disabled }: {
  label: string
  onClick: () => void
  chevron?: boolean
  disabled?: boolean
}) {
  if (disabled) {
    return (
      <div
        aria-disabled
        title="Coming soon — Fillout form not yet configured for this service"
        className="w-full font-bold text-[14px] px-5 py-3.5 rounded-full leading-tight flex items-center justify-center gap-2 cursor-not-allowed select-none"
        style={{ background: '#e8e6e3', color: '#9ca3af' }}
      >
        <span>{label}</span>
        <span
          className="text-[10px] font-bold uppercase tracking-[0.8px] px-2 py-0.5 rounded-full"
          style={{ background: 'rgba(0,0,0,0.06)', color: '#6b7280' }}
        >
          Coming soon
        </span>
      </div>
    )
  }
  return (
    <button
      onClick={onClick}
      className="w-full text-white font-bold text-[14px] px-5 py-3.5 rounded-full shadow-sm transition-all hover:shadow-md hover:-translate-y-px cursor-pointer leading-tight flex items-center justify-center gap-2"
      style={{ background: '#D42020' }}
    >
      <span>{label}</span>
      {chevron && <span className="opacity-80">→</span>}
    </button>
  )
}

// ── Sub-grid: a category's children ──────────────────────────────────────────

function SubGrid({
  parent, onPick, onBack,
}: {
  parent: ReturnType<typeof getRequestType> & {}
  onPick: (id: string) => void
  onBack: () => void
}) {
  const children = getChildren(parent.id)
  return (
    <div>
      <BackLink onBack={onBack} label="Back to request types" />
      <div className="flex flex-col items-center text-center mb-6 mt-3">
        <div className="w-10 h-10 rounded-full flex items-center justify-center mb-2.5"
          style={{ background: 'rgba(212,32,32,0.1)' }}>
          <span className="text-[18px]" style={{ color: '#D42020' }}>✓</span>
        </div>
        <h2 className="text-[20px] md:text-[24px] font-extrabold leading-tight" style={{ color: '#D42020' }}>
          {parent.label} —<br />what would you like to do today?
        </h2>
      </div>
      {children.length === 0 ? (
        <div className="text-center text-[13px] text-gray-400 py-8">
          No sub-options configured yet. Pick a different category or contact your PM.
        </div>
      ) : (
        <ButtonGrid items={children} onPick={onPick} />
      )}
    </div>
  )
}

// ── Website Change branch (BugHerd shortcut) ────────────────────────────────

function WebsiteChangePanel({ company, onBack }: { company: any; onBack: () => void }) {
  return (
    <div>
      <BackLink onBack={onBack} label="Back to request types" />
      <div className="bg-red-50/50 border-[1.5px] border-red-100 rounded-xl p-5 mt-3">
        <div className="font-bold text-[15px] mb-2">Website changes via BugHerd</div>
        <p className="text-[13.5px] text-gray-500 mb-4 leading-relaxed">Select a site to open BugHerd and tag changes directly on your website.</p>
        {(company?.sites ?? []).length === 0 && (
          <div className="text-[13px] text-gray-400 italic">No BugHerd sites linked to this company yet.</div>
        )}
        {(company?.sites ?? []).map((s: any) => (
          <a key={s.id} href={s.bugherd_url} target="_blank" rel="noopener noreferrer"
            className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-[#D42020] text-white font-semibold text-[13.5px] mb-2 hover:bg-[#b01818] transition-colors no-underline">
            <span>⬡</span> {s.name} <span className="ml-auto opacity-70 text-xs">↗</span>
          </a>
        ))}
      </div>
    </div>
  )
}

// ── Brief panel: turnaround + Fillout iframe ────────────────────────────────

function BriefPanel({
  typeId, typeLabel, fastTrack, onFastTrackChange, timing, filloutSrc, onBack, parentLabel,
}: {
  typeId: string
  typeLabel: string
  fastTrack: boolean
  onFastTrackChange: (v: boolean) => void
  timing: NonNullable<ReturnType<typeof resolveTiming>>
  filloutSrc: string
  onBack: () => void
  parentLabel: string | null
}) {
  return (
    <div className="flex flex-col gap-3.5">
      <BackLink onBack={onBack} label={parentLabel ? `Back to ${parentLabel} options` : 'Back to request types'} />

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
          {/* <div className="text-[12px] text-gray-500 leading-snug mt-0.5">
            Requires pre-approval from Christine. Target mix is &gt; 80% Standard / &lt; 20% Fast Track.
          </div> */}
        </div>
      </label>

      <TurnaroundPanel typeLabel={typeLabel} fastTrack={fastTrack} timing={timing} />

      {/* Side-by-side on desktop: AI brief assistant on the left, Fillout
          iframe on the right. Stacks on mobile (<1024px). The Fillout
          iframe is cross-origin so we can't read field values from it —
          the assistant operates on a separate textarea the user drafts in
          and pastes from. */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-3.5">
        <BriefAssistant
          typeId={typeId}
          typeLabel={typeLabel}
          fastTrack={fastTrack}
        />
        <div className="rounded-xl border-[1.5px] border-[#e8e6e3] overflow-hidden bg-white">
          <iframe
            key={`${typeId}-${fastTrack}`}
            src={filloutSrc}
            title="Brief form"
            style={{ width: '100%', height: 620, border: 'none', display: 'block' }}
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      </div>

      <div className="flex items-center justify-end">
        <a
          href={filloutSrc}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[12.5px] font-semibold text-[#D42020] hover:underline"
        >
          Open in new tab ↗
        </a>
      </div>
    </div>
  )
}

function BackLink({ onBack, label }: { onBack: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onBack}
      className="text-[12.5px] font-semibold text-gray-500 hover:text-[#D42020] cursor-pointer self-start"
    >
      ← {label}
    </button>
  )
}

// ── Turnaround breakdown ────────────────────────────────────────────────────

function TurnaroundPanel({
  typeLabel, fastTrack, timing,
}: {
  typeLabel: string
  fastTrack: boolean
  timing: NonNullable<ReturnType<typeof resolveTiming>>
}) {
  const lane = fastTrack ? 'fastTrack' : 'standard'
  const accent = fastTrack ? '#D42020' : '#1a1a1a'
  const initial = timing.initialBuild[lane]
  const approval = timing.approval ? timing.approval[lane] : null
  const amends = timing.amendsBuild[lane]
  const formal = timing.formalApproval
  const overall = timing.overall[lane]

  return (
    <div className="rounded-xl border-[1.5px] border-[#e8e6e3] overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5" style={{ background: '#faf9f8' }}>
        <div className="flex items-baseline gap-2">
          <span className="text-[14px] font-bold">{typeLabel}</span>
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
        <Cell label={`G247 amends (${timing.amendCycles} cycle${timing.amendCycles === 1 ? '' : 's'})`} value={amends > 0 ? `${days(amends)} ea` : '—'} />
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
