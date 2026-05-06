import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { updateItemStatusByIndex, createItemUpdate } from '@/lib/monday/client'
import { fetchQuote, resolveStageLabelIndex, QUOTES_BOARD_ID } from '@/lib/monday/quotes'

export const dynamic = 'force-dynamic'

export async function POST(req: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await supabase
    .from('profiles')
    .select('name, role, email')
    .eq('id', user.id)
    .single()
  if (!profile) return NextResponse.json({ error: 'No profile' }, { status: 401 })

  const { itemId } = await params
  const body = await req.json().catch(() => ({} as any))
  const action: 'approve' | 'reject' = body?.action
  const comment: string = body?.comment ?? ''
  if (action !== 'approve' && action !== 'reject') {
    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  }

  const quote = await fetchQuote(itemId)
  if (!quote) return NextResponse.json({ error: 'Quote not found' }, { status: 404 })

  // Authorisation: PM / superadmin can act on any quote, clients only on their own.
  const isStaff = profile.role === 'pm' || profile.role === 'superadmin'
  if (!isStaff) {
    const userEmail   = (profile.email ?? user.email ?? '').toLowerCase().trim()
    const quoteEmail  = (quote.clientEmail ?? '').toLowerCase().trim()
    if (!userEmail || !quoteEmail || userEmail !== quoteEmail) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
  }

  const target = action === 'approve' ? 'Won' : 'Lost'
  const resolved = await resolveStageLabelIndex(target)
  if (!resolved) {
    return NextResponse.json({ error: `Q. Stage label "${target}" not found on Monday board` }, { status: 500 })
  }

  try {
    await updateItemStatusByIndex(QUOTES_BOARD_ID, itemId, resolved.columnId, resolved.index)

    const author = profile.name ?? user.email ?? 'G247 Portal'
    const verb   = action === 'approve' ? 'approved' : 'rejected'
    const noteBody = comment.trim().length > 0
      ? `🟢 ${author} ${verb} this quote via the G247 Portal:\n\n${comment.trim()}`
      : `🟢 ${author} ${verb} this quote via the G247 Portal.`
    await createItemUpdate(itemId, noteBody)

    return NextResponse.json({ ok: true, status: target })
  } catch (e: any) {
    console.error('[quote-decision] failed', e)
    return NextResponse.json({ error: e.message ?? 'Quote action failed' }, { status: 500 })
  }
}
