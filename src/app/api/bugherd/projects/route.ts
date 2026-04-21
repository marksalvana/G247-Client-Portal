import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { listAccessibleProjects } from '@/lib/bugherd/client'

export const dynamic = 'force-dynamic'

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'superadmin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  try {
    const projects = await listAccessibleProjects()
    return NextResponse.json({ projects })
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? 'Failed to list projects' }, { status: 500 })
  }
}
