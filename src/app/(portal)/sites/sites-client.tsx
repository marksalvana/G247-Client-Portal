'use client'

import { useEffect, useState } from 'react'

type Stats = {
  total: number
  pendingClientReview: number
  pendingSource?: 'column' | 'tag' | 'feedback-status'
  byStatus?: Record<string, number>
  clientReviewColumn?: { id: number; name: string } | null
}

const pendingSourceLabel: Record<NonNullable<Stats['pendingSource']>, string> = {
  'column':          'custom column',
  'tag':             'tagged "client review"',
  'feedback-status': 'new feedback',
}

function SiteCard({ site }: { site: any }) {
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!site.bugherd_project_id) {
        if (!cancelled) { setLoading(false); setError('BugHerd project not linked') }
        return
      }
      try {
        const res = await fetch(`/api/bugherd/stats/${site.id}`)
        const json = await res.json()
        if (cancelled) return
        if (!res.ok) setError(json.error ?? 'Failed to load stats')
        else setStats(json)
      } catch (e: any) {
        if (!cancelled) setError(e.message ?? 'Failed to load stats')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [site.id, site.bugherd_project_id])

  return (
    <div className="bg-white rounded-xl p-6 border border-[#e8e6e3] shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
      <div className="flex items-start justify-between mb-3.5">
        <div className="w-11 h-11 rounded-xl flex items-center justify-center text-xl" style={{ background: 'rgba(212,32,32,0.08)' }}>⬡</div>
        {site.companies?.name && <span className="text-[11px] text-gray-400 font-semibold">{site.companies.name}</span>}
      </div>
      <div className="text-[16px] font-bold mb-1">{site.name}</div>
      <div className="text-[13px] text-gray-400 mb-4 truncate">{site.url}</div>

      <div className="grid grid-cols-2 gap-2.5 mb-4">
        <div className="p-3 bg-[#faf9f8] rounded-lg border border-[#e8e6e3]">
          <div className="text-[10.5px] font-bold text-gray-400 uppercase tracking-wide mb-1">Total tasks</div>
          <div className="text-[20px] font-extrabold leading-none">
            {loading ? '…' : (stats?.total ?? '—')}
          </div>
        </div>
        <div className="p-3 rounded-lg border" style={{ background: 'rgba(212,32,32,0.06)', borderColor: 'rgba(212,32,32,0.25)' }}>
          <div className="text-[10.5px] font-bold uppercase tracking-wide mb-1 truncate" style={{ color: '#D42020' }}>
            {stats?.clientReviewColumn?.name ?? 'For client approval'}
          </div>
          <div className="text-[20px] font-extrabold leading-none" style={{ color: '#D42020' }}>
            {loading ? '…' : (stats?.pendingClientReview ?? '—')}
          </div>
          {stats?.pendingSource && (
            <div className="text-[9.5px] text-gray-400 mt-1 truncate">via {pendingSourceLabel[stats.pendingSource]}</div>
          )}
        </div>
      </div>

      {error && <div className="text-[11.5px] text-gray-400 mb-3">{error}</div>}

      <a href={site.bugherd_url} target="_blank" rel="noopener noreferrer"
        className="flex items-center justify-center gap-2 py-3 rounded-[9px] font-bold text-[14px] text-white no-underline hover:opacity-90 transition-opacity"
        style={{ background: '#D42020' }}>
        Open BugHerd ↗
      </a>
    </div>
  )
}

export function SitesClient({ profile, sites }: { profile: any; sites: any[] }) {
  const isClient = profile.role === 'client_admin' || profile.role === 'client_user'

  return (
    <div className="p-9 overflow-y-auto h-full">
      <div className="mb-6">
        <h1 className="text-2xl font-extrabold">BugHerd Sites</h1>
        <p className="text-[14px] text-gray-400 mt-1">
          {isClient
            ? 'Select a site below to open BugHerd and tag changes directly on your live website.'
            : 'Dashboard of all BugHerd sites — total tasks and tickets pending client review.'}
        </p>
      </div>

      {sites.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <div className="text-4xl opacity-20 mb-3">⬡</div>
          <div className="text-[15px] font-semibold mb-1.5">No sites connected</div>
          <div className="text-[13px]">{isClient ? 'Contact your account manager to connect a site.' : 'Add a site from the admin panel to get started.'}</div>
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4">
          {sites.map(s => <SiteCard key={s.id} site={s} />)}
        </div>
      )}
    </div>
  )
}
