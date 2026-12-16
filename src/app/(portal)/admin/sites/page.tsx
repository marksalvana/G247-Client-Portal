import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { AdminSitesClient } from './admin-sites-client'

export default async function AdminSitesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login/client')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (!profile || profile.role !== 'superadmin') redirect('/dashboard')

  const [{ data: companies }, { data: sites }] = await Promise.all([
    supabase.from('companies').select('id,name,logo').order('name'),
    supabase.from('sites').select('*, companies(name,logo)').order('created_at'),
  ])

  return <AdminSitesClient companies={companies ?? []} sites={sites ?? []} />
}
