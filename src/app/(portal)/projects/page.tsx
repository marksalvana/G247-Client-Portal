import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { getMyBoards, getBoardWithItems } from '@/lib/monday/client'
import { MondayProjectsClient } from './monday-projects-client'

export default async function ProjectsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (!profile) redirect('/login')

  // Client: load their company's board directly
  if (profile.role === 'client_admin' || profile.role === 'client_user') {
    if (!profile.company_id) {
      return <div className="p-10 text-gray-400">No company assigned. Contact your administrator.</div>
    }
    const { data: company } = await supabase
      .from('companies')
      .select('id,name,monday_board_id')
      .eq('id', profile.company_id)
      .single()

    if (!company?.monday_board_id) {
      return <div className="p-10 text-gray-400">No Monday.com board linked to your company yet.</div>
    }

    const board = await getBoardWithItems(company.monday_board_id)
    return <MondayProjectsClient profile={profile} boards={[]} initialBoard={board} />
  }

  // Superadmin / PM: show board picker
  const boards = await getMyBoards()
  return <MondayProjectsClient profile={profile} boards={boards} initialBoard={null} />
}
