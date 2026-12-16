import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { RequestsPageClient } from './requests-client'

export default async function RequestsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login/client')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (!profile) redirect('/login/client')

  let company = null
  if (profile.company_id) {
    const { data } = await supabase.from('companies').select('*, sites(*)').eq('id', profile.company_id).single()
    company = data
  }

  // Clients see new-request modal; admins/PMs see full list
  const { data: requests } = await supabase
    .from('requests')
    .select('*, profiles:user_id(name,avatar_initials), companies(name)')
    .order('created_at', { ascending: false })

  return (
    <RequestsPageClient
      profile={profile}
      company={company}
      requests={requests ?? []}
    />
  )
}
