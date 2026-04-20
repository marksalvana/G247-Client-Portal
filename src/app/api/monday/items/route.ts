import { NextResponse } from 'next/server'
import { createItem, updateItemStatus } from '@/lib/monday/client'
import { createClient } from '@/lib/supabase/server'

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!profile || !['superadmin', 'pm'].includes(profile.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await request.json()
  const { boardId, groupId, itemName, columnValues } = body
  if (!boardId || !itemName) return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })

  try {
    const item = await createItem(boardId, groupId, itemName, columnValues)
    return NextResponse.json({ item })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!profile || !['superadmin', 'pm'].includes(profile.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { itemId, boardId, columnId, value } = await request.json()
  if (!itemId || !boardId || !columnId) return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })

  try {
    const result = await updateItemStatus(itemId, boardId, columnId, value)
    return NextResponse.json({ result })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
