import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getMyBoards, getBoardWithItems } from '@/lib/monday/client'
import { normalizeMondayItem } from '@/lib/monday/helpers'
import { AdminDashboard } from './admin-dashboard'
import { PMDashboard } from './pm-dashboard'
import { ClientDashboard } from './client-dashboard'

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (!profile) redirect('/login')

  if (profile.role === 'superadmin') {
    const [{ data: companies }, boards, { data: quotes }, { data: requests }] = await Promise.all([
      supabase.from('companies').select('*').order('created_at'),
      getMyBoards(),
      supabase.from('quotes').select('*'),
      supabase.from('requests').select('*, profiles:user_id(name), companies(name)').order('created_at', { ascending: false }),
    ])
    return <AdminDashboard companies={companies ?? []} boards={boards} quotes={quotes ?? []} requests={requests ?? []} />
  }

  if (profile.role === 'pm') {
    const [{ data: companyPms }, { data: approvals }, { data: requests }] = await Promise.all([
      supabase.from('company_pms').select('company_id, companies(id,name,logo,industry,status,monday_board_id)').eq('user_id', user.id),
      supabase.from('approvals').select('*, projects(company_id,name)').eq('status', 'Pending'),
      supabase.from('requests').select('*, companies(name)').order('created_at', { ascending: false }),
    ])

    const boardFetches = (companyPms ?? [])
      .filter((cp: any) => cp.companies?.monday_board_id)
      .map((cp: any) => getBoardWithItems(cp.companies.monday_board_id).then(b => ({ board: b, company: cp.companies })))

    const boardResults = await Promise.all(boardFetches)
    const projects = boardResults.flatMap(({ board, company }) =>
      (board?.items_page?.items ?? []).map((item: any) =>
        normalizeMondayItem(item, board.columns ?? [], company.id)
      )
    )

    return <PMDashboard profile={profile} projects={projects} approvals={approvals ?? []} requests={requests ?? []} companyPms={companyPms ?? []} />
  }

  // Client
  if (!profile.company_id) {
    return <div className="p-10 text-gray-400">No company assigned. Contact your administrator.</div>
  }

  const [{ data: company }, { data: quotes }, { data: approvals }] = await Promise.all([
    supabase.from('companies').select('*, sites(*)').eq('id', profile.company_id).single(),
    supabase.from('quotes').select('*').eq('company_id', profile.company_id).order('issued_date', { ascending: false }),
    supabase.from('approvals').select('*').eq('company_id', profile.company_id).order('created_at', { ascending: false }),
  ])

  let projects: any[] = []
  if (company?.monday_board_id) {
    const board = await getBoardWithItems(company.monday_board_id)
    projects = (board?.items_page?.items ?? []).map((item: any) =>
      normalizeMondayItem(item, board.columns ?? [], profile.company_id)
    )
  }

  return <ClientDashboard profile={profile} company={company} projects={projects} quotes={quotes ?? []} approvals={approvals ?? []} />
}
