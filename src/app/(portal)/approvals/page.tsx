import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { ApprovalsClient } from './approvals-client'

export default async function ApprovalsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (!profile) redirect('/login')

  let query = supabase
    .from('approvals')
    .select('*, projects(name,company_id), sites(name,url,bugherd_url), companies(name)')
    .order('created_at', { ascending: false })

  if (profile.company_id) query = query.eq('company_id', profile.company_id)

  const { data: approvals } = await query

  return <ApprovalsClient profile={profile} approvals={approvals ?? []} />
}
