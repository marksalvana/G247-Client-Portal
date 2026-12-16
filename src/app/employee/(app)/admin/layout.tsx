import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { isHrProfile } from '@/lib/portal'

// Training management (courses, progress, quiz reviews): HR users and super
// admins. RLS enforces the same rule on the data itself.
export default async function EmployeeAdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login?portal=employee')
  const { data: profile } = await supabase.from('profiles').select('role, is_hr, employee_status').eq('id', user.id).single()
  if (!isHrProfile(profile)) redirect('/employee')
  return <>{children}</>
}
