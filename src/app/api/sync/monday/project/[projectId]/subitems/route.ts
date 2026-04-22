import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { syncItemSubitems } from '@/lib/monday/sync'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

async function authorize(request: Request) {
  const header = request.headers.get('authorization')
  if (header && process.env.CRON_SECRET && header === `Bearer ${process.env.CRON_SECRET}`) {
    return { ok: true as const, source: 'cron' }
  }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false as const, status: 401, message: 'Unauthorized' }
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!profile || profile.role !== 'superadmin') {
    return { ok: false as const, status: 403, message: 'Forbidden' }
  }
  return { ok: true as const, source: 'user' }
}

export async function POST(request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const auth = await authorize(request)
  if (!auth.ok) return NextResponse.json({ error: auth.message }, { status: auth.status })

  const { projectId } = await params
  try {
    const result = await syncItemSubitems(projectId)
    return NextResponse.json({ ok: !result.error, ...result })
  } catch (e: any) {
    console.error('[monday-sync-subitems] failed', e)
    return NextResponse.json({ error: e.message ?? 'Subitem sync failed' }, { status: 500 })
  }
}
