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

async function requireSuperadmin() {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!profile || profile.role !== 'superadmin') {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }
  return { user }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireSuperadmin()
  if ('error' in gate) return gate.error
  const { id } = await params

  const body = await request.json().catch(() => ({}))
  const { name, role, company_id, password } = body ?? {}

  const admin = adminClient()

  const profileUpdate: Record<string, any> = {}
  if (typeof name === 'string' && name.trim()) profileUpdate.name = name.trim()
  if (typeof role === 'string') profileUpdate.role = role
  if (company_id !== undefined) profileUpdate.company_id = company_id || null

  const { data: before } = await admin.from('profiles').select('role, start_date').eq('id', id).single()
  const becomesEmployee = typeof role === 'string' && isEmployeeRole(role) && !isEmployeeRole(before?.role)
  if (becomesEmployee && !before?.start_date) profileUpdate.start_date = new Date().toISOString().slice(0, 10)

  if (Object.keys(profileUpdate).length > 0) {
    const { error } = await admin.from('profiles').update(profileUpdate).eq('id', id)
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  }
  // New to the Employee Portal → assign the required onboarding trainings.
  if (becomesEmployee) await assignOnboarding(admin, id, gate.user.id)

  if (password && typeof password === 'string' && password.length >= 6) {
    const { error } = await admin.auth.admin.updateUserById(id, { password })
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  }

  const { data: updated } = await admin.from('profiles').select('*').eq('id', id).single()
  return NextResponse.json({ user: updated })
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireSuperadmin()
  if ('error' in gate) return gate.error
  const { id } = await params

  if (gate.user.id === id) {
    return NextResponse.json({ error: "You can't delete your own account here." }, { status: 400 })
  }

  const admin = adminClient()
  // Deleting the auth user cascades to profiles via the FK on profiles.id.
  const { error } = await admin.auth.admin.deleteUser(id)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })

  return NextResponse.json({ ok: true })
}
