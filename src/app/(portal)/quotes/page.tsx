import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { QuotesClient } from './quotes-client'

export default async function QuotesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (!profile) redirect('/login')

  let query = supabase
    .from('quotes')
    .select('*, quote_items(*), companies(name)')
    .order('issued_date', { ascending: false })

  if (profile.company_id) query = query.eq('company_id', profile.company_id)

  const { data: quotes } = await query

  return <QuotesClient profile={profile} quotes={quotes ?? []} />
}
