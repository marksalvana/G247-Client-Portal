import { NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient } from '@supabase/supabase-js'
import { assignOnboarding } from '@/lib/lms/server'
import { isEmployeeRole } from '@/lib/portal'

function adminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

export async function POST(request: Request) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!profile || profile.role !== 'superadmin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { name, email, password, role, company_id } = await request.json()
  if (!name || !email || !password) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
  }

  const admin = adminClient()
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    user_metadata: { name },
    // Role goes in app_metadata: only the service role can set it, and the
    // handle_new_user trigger (migration 017) reads it from there.
    app_metadata: { role: role ?? 'client_user' },
    email_confirm: true,
  })

  if (error) return NextResponse.json({ error: error.message }, { status: 400 })

  // Set role (and company) on the profile directly with the service role, so
  // the chosen role sticks whether or not migration 017 has been applied yet.
  const { error: profileError } = await admin.from('profiles')
    .update({ role: role ?? 'client_user', ...(company_id ? { company_id } : {}) })
    .eq('id', data.user.id)
  if (profileError) return NextResponse.json({ error: profileError.message }, { status: 400 })

  if (isEmployeeRole(role)) {
    await admin.from('profiles').update({ start_date: new Date().toISOString().slice(0, 10) }).eq('id', data.user.id)
    await assignOnboarding(admin, data.user.id, user.id)
  }

  return NextResponse.json({ user: data.user })
}
