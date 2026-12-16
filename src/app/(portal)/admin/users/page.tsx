import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { UsersClient } from './users-client'

export default async function UsersPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login/client')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (!profile || profile.role !== 'superadmin') redirect('/dashboard')

  const [{ data: users }, { data: companies }] = await Promise.all([
    supabase.from('profiles').select('*').order('name'),
    supabase.from('companies').select('id,name').order('name'),
  ])

  return <UsersClient users={users ?? []} companies={companies ?? []} />
}
