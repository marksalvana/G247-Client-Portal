import { NextResponse } from 'next/server'
import { getBoardWithItems, getMyBoards } from '@/lib/monday/client'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const boardId = searchParams.get('boardId')

  try {
    if (boardId) {
      const items = await getBoardWithItems(boardId)
      return NextResponse.json({ items })
    }
    const boards = await getMyBoards()
    return NextResponse.json({ boards })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
