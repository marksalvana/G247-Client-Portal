import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { PortalShell } from './portal-shell'

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login/client')

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()

  if (!profile) redirect('/login/client')
  // Employees (non-staff) only have access to the Employee Portal.
  if (profile.role === 'employee') redirect('/employee')
  // Offboarded staff (PMs / superadmins) lose client-portal access too.
  if (profile.employee_status === 'inactive') redirect('/employee/pending')

  let company = null
  if (profile.company_id) {
    const { data } = await supabase
      .from('companies')
      .select('*, sites(*)')
      .eq('id', profile.company_id)
      .single()
    company = data
  }

  return (
    <PortalShell profile={profile} company={company}>
      {children}
    </PortalShell>
  )
}
