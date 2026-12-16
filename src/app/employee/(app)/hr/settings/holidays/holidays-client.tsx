'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Btn, EmptyState, Field, Input } from '@/components/ui/form'
import { CountrySelect } from '@/components/hr/country-select'
import { countryName, isCountryCode } from '@/lib/countries'
import { createClient } from '@/lib/supabase/client'
import { todayISO } from '@/lib/lms/shared'
import { fmtRange } from '@/lib/leave/shared'
import { HOLIDAYS_PATH } from '@/lib/settings'
import type { Profile, PublicHoliday } from '@/types'

type Msg = { tone: 'ok' | 'err'; text: string } | null

// Company Settings → Public holidays: one calendar per country. An employee's
// leave-day count excludes the holidays of their own country.
export function HolidaysSettings({ holidays, employees, year, selected }: {
  holidays: PublicHoliday[]; employees: Profile[]; year: number; selected: string | null
}) {
  const router = useRouter()
  const [msg, setMsg] = useState<Msg>(null)
  const [form, setForm] = useState({ date: '', name: '' })
  const [busy, setBusy] = useState(false)
  const db = createClient()
  const today = todayISO()
  const active = employees.filter(e => e.employee_status !== 'inactive')
  const unassigned = active.filter(e => !e.country_code)

  // Countries with active employees or holidays: most employees first.
  const stats = new Map<string, { staff: number; holidays: number }>()
  const stat = (c: string) => { if (!stats.has(c)) stats.set(c, { staff: 0, holidays: 0 }); return stats.get(c)! }
  for (const e of active) if (e.country_code) stat(e.country_code).staff++
  for (const h of holidays) stat(h.country_code).holidays++
  const ordered = [...stats.keys()].sort((a, b) => stats.get(b)!.staff - stats.get(a)!.staff || countryName(a).localeCompare(countryName(b)))
  const country = selected && isCountryCode(selected) ? selected : ordered[0] ?? ''
  if (country && !stats.has(country)) { stat(country); ordered.push(country) }   // newly picked, nothing set up yet

  const name = countryName(country)
  const list = holidays.filter(h => h.country_code === country)
  const people = active.filter(e => e.country_code === country)
  const go = (c: string) => { setMsg(null); router.push(`${HOLIDAYS_PATH}?country=${c}`, { scroll: false }) }

  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null)
    const { error } = await db.from('public_holidays').insert({ country_code: country, date: form.date, name: form.name.trim() })
    setBusy(false)
    if (error) { setMsg({ tone: 'err', text: error.code === '23505' ? `There is already a ${name} holiday on that date.` : error.message }); return }
    setMsg({ tone: 'ok', text: `${name} public holiday added.` }); setForm({ date: '', name: '' }); router.refresh()
  }
  const remove = async (h: PublicHoliday) => {
    if (!confirm(`Remove ${h.name} (${h.date}) from ${countryName(h.country_code)}'s public holidays?`)) return
    setMsg(null)
    const { error } = await db.from('public_holidays').delete().eq('country_code', h.country_code).eq('date', h.date)
    if (error) { setMsg({ tone: 'err', text: error.message }); return }
    setMsg({ tone: 'ok', text: `${countryName(h.country_code)} public holiday removed.` }); router.refresh()
  }

  return (
    <>
      {msg && <div className="mb-4 text-[13px] rounded-lg px-3 py-2" role="status" style={msg.tone === 'ok' ? { background: '#f0fdf4', color: '#15803d' } : { background: '#fef2f2', color: '#b91c1c' }}>{msg.text}</div>}

      {unassigned.length > 0 && (
        <div className="mb-4 text-[13px] rounded-lg px-3 py-2" style={{ background: '#fffbeb', color: '#b45309' }} data-testid="holiday-unassigned">
          <b>{unassigned.length} employee{unassigned.length === 1 ? ' has' : 's have'} no country</b>, so no public holidays are excluded from their leave:{' '}
          {unassigned.map((p, i) => <span key={p.id}>{i > 0 && ', '}<Link href={`/employee/hr/employees/${p.id}`} className="font-semibold underline">{p.name}</Link></span>)}.
        </div>
      )}

      <div className="flex items-center gap-2 flex-wrap mb-4" data-testid="holiday-countries">
        {ordered.map(c => {
          const s = stats.get(c)!
          const on = c === country
          return (
            <button key={c} onClick={() => go(c)} data-testid={`holiday-country-${c}`} aria-pressed={on}
              className="px-3.5 py-1.5 rounded-lg text-[13px] font-semibold border cursor-pointer text-left"
              style={on ? { background: '#1a1a1a', color: 'white', borderColor: '#1a1a1a' } : { background: 'white', color: '#374151', borderColor: '#e8e6e3' }}>
              {countryName(c)}
              <span className="ml-2 text-[11px] font-normal" style={{ color: on ? 'rgba(255,255,255,.7)' : (s.staff > 0 && s.holidays === 0 ? '#b45309' : '#9ca3af') }}>
                {s.staff} staff · {s.holidays} holiday{s.holidays === 1 ? '' : 's'}
              </span>
            </button>
          )
        })}
        <CountrySelect value="" onChange={c => c && go(c)} exclude={ordered} emptyLabel="+ Add a country…" aria-label="Add a country" className="!w-52 !py-1.5 !text-[13px]" />
      </div>

      {!country ? (
        <Card><EmptyState icon="⚑" message="No countries yet" sub="Pick a country above to set up its public holidays, then set each employee’s country in Employee Records." /></Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4">
          <Card className="!p-0 overflow-hidden">
            <div className="px-5 py-4 border-b border-[#e8e6e3]">
              <h2 className="text-[15px] font-bold" data-testid="holiday-list-title">{name} public holidays</h2>
              <p className="text-[12px] text-gray-400 mt-0.5">
                Not counted as leave days for employees in {name}{people.length ? '' : ' (none yet)'}. Changes apply to new requests.
              </p>
              {people.length > 0 && (
                <p className="text-[12px] text-gray-500 mt-1" data-testid="holiday-country-people">
                  {people.length} employee{people.length === 1 ? '' : 's'}: {people.slice(0, 8).map(p => p.name).join(', ')}{people.length > 8 ? ` and ${people.length - 8} more` : ''}
                </p>
              )}
            </div>
            {list.length === 0 ? <EmptyState icon="◷" message={`No ${name} public holidays for ${year}–${year + 1}`} sub="Add them with the form." /> : [year, year + 1].map(y => {
              const rows = list.filter(h => h.date.startsWith(String(y)))
              if (!rows.length) return null
              return (
                <div key={y}>
                  <div className="px-5 py-1.5 bg-[#faf9f8] border-b border-[#f0eeed] text-[11px] font-bold uppercase tracking-wide text-gray-400">{y} · {rows.length} holiday{rows.length === 1 ? '' : 's'}</div>
                  {rows.map(h => (
                    <div key={h.date} className="flex items-center gap-3 px-4 sm:px-5 py-2.5 border-b border-[#f0eeed] last:border-0 text-[13px]" data-testid="holiday-row" style={{ opacity: h.date < today ? 0.55 : 1 }}>
                      <span className="w-[7.5rem] sm:w-44 shrink-0 text-gray-500">{fmtRange(h.date, h.date)}</span><span className="flex-1 font-semibold">{h.name}</span>
                      <button onClick={() => remove(h)} className="text-[12px] font-semibold cursor-pointer" style={{ color: '#D42020' }}>Remove</button>
                    </div>
                  ))}
                </div>
              )
            })}
          </Card>
          <Card className="self-start">
            <h2 className="text-[15px] font-bold mb-3">Add a holiday · {name}</h2>
            <form onSubmit={add} className="flex flex-col gap-3">
              <Field label="Date" required><Input type="date" required min={`${year}-01-01`} max={`${year + 1}-12-31`} value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} aria-label="Holiday date" /></Field>
              <Field label="Name" required><Input required maxLength={100} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Melbourne Cup Day" aria-label="Holiday name" /></Field>
              <Btn type="submit" disabled={busy}>Add holiday</Btn>
            </form>
          </Card>
        </div>
      )}
    </>
  )
}
