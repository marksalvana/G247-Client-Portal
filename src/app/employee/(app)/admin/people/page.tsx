import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { PeopleClient } from './people-client'
import type { Profile } from '@/types'

export const dynamic = 'force-dynamic'

// Completion tracking across all employees (superadmin; RLS-enforced).
export default async function PeoplePage() {
  const supabase = await createClient()
  const [{ data: people }, { data: courses }, { data: assignments }, { data: requests }, { data: invites }] = await Promise.all([
    supabase.from('profiles').select('*').in('role', ['superadmin', 'pm', 'employee']).order('name'),
    supabase.from('courses').select('*').eq('is_published', true).order('sort_order'),
    supabase.from('course_assignments').select('*'),
    supabase.from('employee_access_requests').select('*').eq('status', 'pending').order('created_at'),
    supabase.from('employee_invites').select('*').is('accepted_at', null).order('created_at', { ascending: false }),
  ])
  const requesterIds = (requests ?? []).map(r => r.user_id)
  const { data: requesters } = requesterIds.length
    ? await createAdminClient().from('profiles').select('id, name, email, avatar_initials, role, company_id').in('id', requesterIds)   // requesters aren't staff yet
    : { data: [] as Pick<Profile, 'id' | 'name' | 'email' | 'avatar_initials' | 'role' | 'company_id'>[] }

  return (
    <PeopleClient
      people={people ?? []}
      courses={courses ?? []}
      assignments={assignments ?? []}
      requests={(requests ?? []).map(r => ({ ...r, profile: (requesters ?? []).find(p => p.id === r.user_id) ?? null }))}
      invites={invites ?? []}
    />
  )
}
