import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { syncCompanyById } from '@/lib/monday/sync'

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

async function run(request: Request, companyId: string) {
  const auth = await authorize(request)
  if (!auth.ok) return NextResponse.json({ error: auth.message }, { status: auth.status })

  try {
    const stats = await syncCompanyById(companyId)
    if (stats.errors.length > 0) console.warn('[monday-sync-company] partial errors', stats.errors)
    console.log('[monday-sync-company]', { source: auth.source, companyId, ...stats, errors_count: stats.errors.length })
    return NextResponse.json({ ok: true, ...stats })
  } catch (e: any) {
    console.error('[monday-sync-company] failed', e)
    return NextResponse.json({ error: e.message ?? 'Sync failed' }, { status: 500 })
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ companyId: string }> }) {
  const { companyId } = await params
  return run(request, companyId)
}
export async function GET(request: Request, { params }: { params: Promise<{ companyId: string }> }) {
  const { companyId } = await params
  return run(request, companyId)
}
