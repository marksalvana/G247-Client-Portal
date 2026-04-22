import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { syncCompanyPage } from '@/lib/monday/sync'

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

export async function POST(request: Request, { params }: { params: Promise<{ companyId: string }> }) {
  const auth = await authorize(request)
  if (!auth.ok) return NextResponse.json({ error: auth.message }, { status: auth.status })

  const { companyId } = await params
  const url = new URL(request.url)
  const cursor = url.searchParams.get('cursor') || null

  try {
    const result = await syncCompanyPage(companyId, cursor)
    console.log('[monday-sync-page]', {
      source: auth.source,
      companyId,
      items_processed: result.items_processed,
      subitems_processed: result.subitems_processed,
      projects_upserted: result.projects_upserted,
      tasks_upserted: result.tasks_upserted,
      done: result.done,
      errors_count: result.errors.length,
    })
    return NextResponse.json({ ok: true, ...result })
  } catch (e: any) {
    console.error('[monday-sync-page] failed', e)
    return NextResponse.json({ error: e.message ?? 'Sync failed' }, { status: 500 })
  }
}
