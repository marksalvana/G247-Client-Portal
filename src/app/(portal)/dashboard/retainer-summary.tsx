'use client'

import { Card } from '@/components/ui/card'
import {
  workdaysInMonth,
  workdaysElapsedInMonth,
  workdaysRemainingInMonth,
} from '@/lib/workdays'

export type RetainerInput = {
  companyName: string
  retainerHoursAnnual:    number | null
  retainerHoursMtdTarget: number | null
  actualMtdHrs:           number
  fcToComeHrs:            number
}

function formatHours(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—'
  if (!Number.isFinite(n)) return '—'
  return `${n.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} hrs`
}

// Postgres `numeric` columns are returned by PostgREST/Supabase as STRINGS
// (preserves arbitrary precision), so a `typeof === 'number'` guard would
// reject every row and leave the sum at zero. Coerce defensively.
function toNumber(v: unknown): number | null {
  if (v === null || v === undefined) return null
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string') {
    const trimmed = v.trim()
    if (!trimmed) return null
    const n = Number(trimmed)
    return Number.isFinite(n) ? n : null
  }
  return null
}

// Aggregates per-project hours into the three sums the widget needs. Matches
// what the Monday "iNova Retainer Dashboard" widget computes:
//
// Actual MTD             = SUM(projects.act_mtd_hrs)       ← "ACT MTD NUi"             (numeric_mm31y49s)
// F/C booked             = SUM(projects.fc_end_month_b)    ← "F/C to end of month NUi" (numeric_mm31vrem)
// Est. Retainer by Month = SUM(projects.run_rate_forecast) ← "Run-rate forecast F"     (formula_mm1znk9a)
//
// The historical RetainerInput field names are kept — only the underlying
// columns changed. `retainerHoursMtdTarget` is now driven by the run-rate
// roll-up rather than the manually-set company field.
export function sumRetainerProjects(projects: {
  act_mtd_hrs?: number | string | null
  fc_end_month_b?: number | string | null
  run_rate_forecast?: number | string | null
  monday_state?: string | null
}[]) {
  let actualMtdHrs  = 0
  let fcToComeHrs   = 0
  let runRateHrs    = 0
  let runRateSeen   = false
  for (const p of projects ?? []) {
    if (p?.monday_state && p.monday_state !== 'active') continue
    const a = toNumber(p?.act_mtd_hrs)
    const b = toNumber(p?.fc_end_month_b)
    const r = toNumber(p?.run_rate_forecast)
    if (a !== null) actualMtdHrs += a
    if (b !== null) fcToComeHrs  += b
    if (r !== null) { runRateHrs += r; runRateSeen = true }
  }
  return {
    actualMtdHrs,
    fcToComeHrs,
    retainerHoursMtdTarget: runRateSeen ? runRateHrs : null,
  }
}

// ── Full variant — the screenshot's 3-column tile grid. ─────────────────────

export function RetainerSummary({ input }: { input: RetainerInput }) {
  // Hide entirely if no annual contract has been configured for this company.
  if (input.retainerHoursAnnual === null || input.retainerHoursAnnual === undefined) return null

  const today = new Date()
  const wdInMonth   = workdaysInMonth(today)
  const wdMtd       = workdaysElapsedInMonth(today)
  const wdRemaining = workdaysRemainingInMonth(today)

  return (
    <Card className="!p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[1.1px]" style={{ color: '#D42020' }}>
            Retainer Dashboard
          </div>
          <div className="text-[15px] font-bold mt-0.5">{input.companyName}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <Tile label="Actual MTD hrs"             value={formatHours(input.actualMtdHrs)} accent="#D42020" />
        <Tile label="Est. Retainer hrs by Month" value={formatHours(input.retainerHoursMtdTarget)} />
        <Tile label="Retainer hrs"               value={formatHours(input.retainerHoursAnnual)} />
        <Tile label="Working Days MTD"           value={String(wdMtd)} />
        <Tile label="Working Days Remaining"     value={String(wdRemaining)} />
        <Tile label="Working Days in Month"      value={String(wdInMonth)} />
        <Tile label="F/C hrs already booked"     value={formatHours(input.fcToComeHrs)} accent="#D42020" wide />
      </div>
    </Card>
  )
}

function Tile({ label, value, accent, wide }: { label: string; value: string; accent?: string; wide?: boolean }) {
  return (
    <div
      className={`px-4 py-3 rounded-xl border bg-white ${wide ? 'md:col-span-1' : ''}`}
      style={{ borderColor: '#e8e6e3' }}
    >
      <div className="text-[10.5px] font-bold uppercase tracking-wide text-gray-400 mb-1.5 leading-tight">{label}</div>
      <div className="text-[22px] md:text-[26px] font-extrabold leading-none" style={{ color: accent ?? '#1a1a1a' }}>
        {value}
      </div>
    </div>
  )
}

// ── Compact variant — one strip per company on PM / Superadmin dashboards. ──

export function RetainerSummaryCompact({ input }: { input: RetainerInput }) {
  if (input.retainerHoursAnnual === null || input.retainerHoursAnnual === undefined) return null

  const today = new Date()
  const wdInMonth   = workdaysInMonth(today)
  const wdMtd       = workdaysElapsedInMonth(today)
  const wdRemaining = workdaysRemainingInMonth(today)

  // Soft warning colour if we're already over the monthly target.
  const overTarget =
    input.retainerHoursMtdTarget !== null
    && input.retainerHoursMtdTarget !== undefined
    && input.actualMtdHrs > input.retainerHoursMtdTarget

  return (
    <div
      className="px-4 py-3 rounded-xl border bg-white flex items-center gap-3 flex-wrap"
      style={{ borderColor: '#e8e6e3' }}
    >
      <div className="min-w-[150px] flex-1">
        <div className="text-[11px] font-bold uppercase tracking-[1px] text-gray-400 leading-tight">Company</div>
        <div className="text-[13.5px] font-bold truncate">{input.companyName}</div>
      </div>
      <CompactCell label="Actual MTD" value={formatHours(input.actualMtdHrs)} accent={overTarget ? '#D42020' : undefined} />
      <CompactCell label="Est. by Month" value={formatHours(input.retainerHoursMtdTarget)} />
      <CompactCell label="Retainer" value={formatHours(input.retainerHoursAnnual)} />
      <CompactCell label="WD MTD" value={String(wdMtd)} />
      <CompactCell label="WD left" value={String(wdRemaining)} />
      <CompactCell label="WD month" value={String(wdInMonth)} />
      <CompactCell label="F/C booked" value={formatHours(input.fcToComeHrs)} accent="#D42020" />
    </div>
  )
}

function CompactCell({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="min-w-[80px]">
      <div className="text-[10.5px] font-bold uppercase tracking-wide text-gray-400 leading-tight">{label}</div>
      <div className="text-[14px] font-extrabold mt-0.5" style={{ color: accent ?? '#1a1a1a' }}>{value}</div>
    </div>
  )
}
