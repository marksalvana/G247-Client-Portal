import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { isHrProfile } from '@/lib/portal'

// HR Management pages: super admins and users with HR access (RLS enforces
// the same on the data; writes go through /api/hr/*).
export default async function HrLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login?portal=employee')
  const { data: profile } = await supabase.from('profiles').select('role, is_hr, employee_status').eq('id', user.id).single()
  if (!isHrProfile(profile)) redirect('/employee')
  return <>{children}</>
}
