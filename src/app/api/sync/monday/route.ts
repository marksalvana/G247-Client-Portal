import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'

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

async function run(request: Request) {
  const auth = await authorize(request)
  if (!auth.ok) return NextResponse.json({ error: auth.message }, { status: auth.status })

  const admin = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )

  const { data: companies, error } = await admin
    .from('companies')
    .select('id, monday_board_id')
    .not('monday_board_id', 'is', null)

  if (error) return NextResponse.json({ error: `Failed to load companies: ${error.message}` }, { status: 500 })

  const origin = new URL(request.url).origin
  const authHeader = request.headers.get('authorization')
    ?? (process.env.CRON_SECRET ? `Bearer ${process.env.CRON_SECRET}` : '')

  // Fan out: each company gets its own function invocation (and its own 60s
  // budget). We still await them here so the caller sees a unified report;
  // one slow board no longer blocks the rest.
  const cookieHeader = request.headers.get('cookie') ?? ''
  const results = await Promise.all((companies ?? []).map(async (company) => {
    try {
      const res = await fetch(`${origin}/api/sync/monday/${company.id}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authHeader ? { authorization: authHeader } : {}),
          ...(cookieHeader ? { cookie: cookieHeader } : {}),
        },
      })
      const text = await res.text()
      let parsed: any
      try { parsed = JSON.parse(text) } catch { parsed = { error: text.slice(0, 200) } }
      if (!res.ok) return { company_id: company.id, ok: false, status: res.status, error: parsed?.error ?? 'Sync failed' }
      return { company_id: company.id, ok: true, ...parsed }
    } catch (e: any) {
      return { company_id: company.id, ok: false, error: e.message ?? String(e) }
    }
  }))

  const aggregate = results.reduce((acc: any, r: any) => {
    if (r.ok) {
      acc.companies_synced  += r.companies_synced  ?? 0
      acc.projects_upserted += r.projects_upserted ?? 0
      acc.tasks_upserted    += r.tasks_upserted    ?? 0
      acc.boards.push(...(r.boards ?? []))
      acc.errors.push(...(r.errors ?? []))
    } else {
      acc.errors.push({ company_id: r.company_id, message: r.error ?? 'Sync failed' })
    }
    return acc
  }, { companies_linked: companies?.length ?? 0, companies_synced: 0, projects_upserted: 0, tasks_upserted: 0, boards: [], errors: [] })

  console.log('[monday-sync]', { source: auth.source, ...aggregate, errors_count: aggregate.errors.length })
  if (aggregate.errors.length > 0) console.warn('[monday-sync] partial errors', aggregate.errors)
  return NextResponse.json({ ok: true, ...aggregate })
}

export async function POST(request: Request) { return run(request) }
export async function GET(request: Request)  { return run(request) }
