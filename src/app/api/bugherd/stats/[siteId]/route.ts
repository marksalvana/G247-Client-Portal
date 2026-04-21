import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getSiteStats } from '@/lib/bugherd/client'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // RLS enforces that the caller can see this site.
  const { data: site, error } = await supabase
    .from('sites')
    .select('bugherd_project_id')
    .eq('id', siteId)
    .single()

  if (error || !site) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (!site.bugherd_project_id) return NextResponse.json({ error: 'No BugHerd project linked' }, { status: 400 })

  try {
    const stats = await getSiteStats(site.bugherd_project_id)
    return NextResponse.json(stats)
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? 'Failed to load stats' }, { status: 500 })
  }
}
