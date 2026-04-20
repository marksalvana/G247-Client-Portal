import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'

export default async function SitesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (!profile) redirect('/login')

  if (!profile.company_id) return <div className="p-10 text-gray-400">No company assigned.</div>

  const { data: sites } = await supabase
    .from('sites')
    .select('*')
    .eq('company_id', profile.company_id)
    .order('created_at')

  return (
    <div className="p-9 overflow-y-auto h-full">
      <div className="mb-6">
        <h1 className="text-2xl font-extrabold">Website Change Requests</h1>
        <p className="text-[14px] text-gray-400 mt-1">Select a site below to open BugHerd and tag changes directly on your live website.</p>
      </div>

      {!sites || sites.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <div className="text-4xl opacity-20 mb-3">⬡</div>
          <div className="text-[15px] font-semibold mb-1.5">No sites connected</div>
          <div className="text-[13px]">Contact your account manager to connect a site.</div>
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4">
          {sites.map(s => (
            <div key={s.id} className="bg-white rounded-xl p-6 border border-[#e8e6e3] shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
              <div className="w-11 h-11 rounded-xl flex items-center justify-center text-xl mb-3.5" style={{ background: 'rgba(212,32,32,0.08)' }}>⬡</div>
              <div className="text-[16px] font-bold mb-1">{s.name}</div>
              <div className="text-[13px] text-gray-400 mb-4">{s.url}</div>

              <div className="p-3 bg-[#faf9f8] rounded-lg border border-[#e8e6e3] mb-3.5">
                <div className="text-[11px] font-bold text-gray-400 uppercase tracking-[0.8px] mb-2">How to use BugHerd</div>
                <ol className="pl-4 text-[12.5px] text-gray-500 leading-loose list-decimal">
                  <li>Click "Open BugHerd" below</li>
                  <li>Browse to the page you want to change</li>
                  <li>Click on any element to add a note</li>
                  <li>Your G247 PM will be notified</li>
                </ol>
              </div>

              <a href={s.bugherd_url} target="_blank" rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 py-3 rounded-[9px] font-bold text-[14px] text-white no-underline hover:opacity-90 transition-opacity"
                style={{ background: '#D42020' }}>
                Open BugHerd ↗
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
