'use client'

import { Select } from '@/components/ui/form'
import { COUNTRIES, countryName } from '@/lib/countries'

// Country picker. Countries already in use (with employees or public
// holidays) are listed first so HR doesn't scroll through ~250 entries.
export function CountrySelect({ value, onChange, inUse = [], emptyLabel = '— Not set —', exclude = [], className, ...props }: {
  value: string
  onChange: (code: string) => void
  inUse?: string[]
  emptyLabel?: string | null   // null = no empty option
  exclude?: string[]
  className?: string
  'aria-label'?: string
  'data-testid'?: string
  disabled?: boolean
}) {
  const skip = new Set(exclude)
  const top = [...new Set(inUse)].filter(c => c && !skip.has(c)).sort((a, b) => countryName(a).localeCompare(countryName(b)))
  const rest = COUNTRIES.filter(([c]) => !skip.has(c) && !top.includes(c))
  return (
    <Select value={value} onChange={e => onChange(e.target.value)} className={className} {...props}>
      {emptyLabel !== null && <option value="">{emptyLabel}</option>}
      {top.length > 0 ? (
        <>
          <optgroup label="In use">{top.map(c => <option key={c} value={c}>{countryName(c)}</option>)}</optgroup>
          <optgroup label="All countries">{rest.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</optgroup>
        </>
      ) : rest.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
    </Select>
  )
}
