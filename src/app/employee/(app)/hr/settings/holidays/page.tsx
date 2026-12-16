import { createClient } from '@/lib/supabase/server'
import { HolidaysSettings } from './holidays-client'
import type { Profile, PublicHoliday } from '@/types'

export const dynamic = 'force-dynamic'

// Company Settings → Public holidays (HR only: the HR layout redirects others,
// and RLS only lets HR write public_holidays).
export default async function HolidaySettingsPage({ searchParams }: { searchParams: Promise<{ country?: string }> }) {
  const { country } = await searchParams
  const supabase = await createClient()
  const year = new Date().getFullYear()
  const [{ data: holidays }, { data: employees }] = await Promise.all([
    supabase.from('public_holidays').select('*').gte('date', `${year}-01-01`).lte('date', `${year + 1}-12-31`).order('date'),
    supabase.from('profiles').select('*').in('role', ['superadmin', 'pm', 'employee']).order('name'),
  ])
  return (
    <HolidaysSettings
      holidays={(holidays ?? []) as PublicHoliday[]}
      employees={(employees ?? []) as Profile[]}
      year={year}
      selected={typeof country === 'string' ? country.toUpperCase() : null}
    />
  )
}
