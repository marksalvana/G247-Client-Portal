import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createItemUpdate } from '@/lib/monday/client'

export const dynamic = 'force-dynamic'

// POST body: { target: 'project' | 'task', id: string, text: string }
export async function POST(req: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await supabase.from('profiles').select('name, role').eq('id', user.id).single()

  const { target, id, text } = await req.json().catch(() => ({} as any))
  if (!target || !id || !text) return NextResponse.json({ error: 'Missing fields' }, { status: 400 })
  if (target !== 'project' && target !== 'task') return NextResponse.json({ error: 'Invalid target' }, { status: 400 })

  // RLS on projects/tasks enforces that the caller has access.
  let mondayId: string | null = null
  if (target === 'project') {
    const { data } = await supabase.from('projects').select('monday_item_id').eq('id', id).single()
    mondayId = data?.monday_item_id ?? null
  } else {
    const { data } = await supabase.from('tasks').select('monday_subitem_id').eq('id', id).single()
    mondayId = data?.monday_subitem_id ?? null
  }

  if (!mondayId) return NextResponse.json({ error: 'No Monday item linked' }, { status: 400 })

  const author = profile?.name ?? 'G247 Portal'
  const body = `💬 ${author} (via G247 Portal):\n\n${text}`

  try {
    const result = await createItemUpdate(mondayId, body)
    return NextResponse.json({ ok: true, update_id: result?.id ?? null })
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? 'Failed to post update to Monday' }, { status: 500 })
  }
}
