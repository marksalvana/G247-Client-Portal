import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { fetchQuotes } from '@/lib/monday/quotes'
import { QuotesClient } from './quotes-client'

export const dynamic = 'force-dynamic'

export default async function QuotesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, name, email, role')
    .eq('id', user.id)
    .single()
  if (!profile) redirect('/login')

  // Clients only see quotes addressed to their email; staff see everything.
  const isStaff = profile.role === 'pm' || profile.role === 'superadmin'
  const filterEmail = isStaff ? null : (profile.email ?? user.email ?? '')

  let quotes: any[] = []
  let error: string | null = null
  try {
    quotes = await fetchQuotes(filterEmail)
  } catch (e: any) {
    error = e?.message ?? 'Failed to load quotes from Monday'
  }

  return <QuotesClient profile={profile} quotes={quotes} error={error} />
}
