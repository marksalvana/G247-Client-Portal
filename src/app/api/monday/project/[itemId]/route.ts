import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { fetchProjectDetail } from '@/lib/monday/project-detail'

// Returns the rich detail payload for a Monday project — used by the
// ProjectExpand panel so it doesn't depend on Supabase having a recent sync.
// Auth-only: any signed-in user can read (RLS guards what's visible to whom
// at the list level; this endpoint just hydrates a single item the caller
// already has a reference to).
export async function GET(_req: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { itemId } = await params
  if (!itemId) return NextResponse.json({ error: 'Missing itemId' }, { status: 400 })

  try {
    const detail = await fetchProjectDetail(itemId)
    if (!detail) return NextResponse.json({ error: 'Project not found on Monday' }, { status: 404 })
    return NextResponse.json(detail)
  } catch (e: any) {
    console.error('[project-detail] fetch failed', e)
    return NextResponse.json({ error: e.message ?? 'Failed to load project from Monday' }, { status: 500 })
  }
}
