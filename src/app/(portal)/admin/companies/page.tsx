import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { CompaniesClient } from './companies-client'

export default async function CompaniesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login/client')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (!profile || profile.role !== 'superadmin') redirect('/dashboard')

  const [{ data: companies }, { data: pms }, { data: companyPms }] = await Promise.all([
    supabase.from('companies').select('*, sites(*)').order('created_at'),
    supabase.from('profiles').select('*').eq('role', 'pm').order('name'),
    supabase.from('company_pms').select('company_id,user_id'),
  ])

  return <CompaniesClient companies={companies ?? []} pms={pms ?? []} companyPms={companyPms ?? []} />
}
