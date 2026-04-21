import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getItemAssets } from '@/lib/monday/client'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // RLS on `projects` enforces that the caller can see this row.
  const { data: project, error } = await supabase
    .from('projects')
    .select('monday_item_id')
    .eq('id', projectId)
    .single()

  if (error || !project) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (!project.monday_item_id) return NextResponse.json({ files: [] })

  try {
    const assets = await getItemAssets(project.monday_item_id)
    return NextResponse.json({ files: assets })
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? 'Failed to load files' }, { status: 500 })
  }
}
