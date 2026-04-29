'use client'

import { useState, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Card } from '@/components/ui/card'
import { StatusBadge, PriorityTag } from '@/components/ui/badge'
import { Btn, Select, EmptyState } from '@/components/ui/form'
import { NewRequestModal } from './new-request-modal'
import { formatDate } from '@/lib/utils'
import { requestTypeLabel } from '@/lib/request-types'

function FastTrackPill() {
  return (
    <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full" style={{ background: 'rgba(212,32,32,0.12)', color: '#D42020' }}>
      ⚡ Fast Track
    </span>
  )
}

export function RequestsPageClient({ profile, company, requests }: {
  profile: any
  company: any
  requests: any[]
}) {
  const searchParams = useSearchParams()
  const router = useRouter()
  const [showModal, setShowModal] = useState(false)
  const defaultType = searchParams.get('type') ?? undefined
  const [localRequests, setLocalRequests] = useState(requests)

  useEffect(() => {
    if (profile.role === 'client_admin' || profile.role === 'client_user') {
      setShowModal(true)
    }
  }, [profile.role])

  const isAdmin = profile.role === 'superadmin' || profile.role === 'pm'

  const updateStatus = async (id: string, status: string) => {
    const supabase = createClient()
    await supabase.from('requests').update({ status }).eq('id', id)
    setLocalRequests(localRequests.map(r => r.id === id ? { ...r, status } : r))
  }

  if (!isAdmin) {
    return (
      <>
        <div className="p-9">
          <h1 className="text-2xl font-extrabold mb-2">New Request</h1>
          <p className="text-gray-400 mb-6">Submit a new request to your G247 team.</p>
          <Btn size="lg" onClick={() => setShowModal(true)}>+ New Request</Btn>

          {localRequests.filter(r => r.company_id === profile.company_id).length > 0 && (
            <div className="mt-8">
              <div className="text-[15px] font-bold mb-4">Your Recent Requests</div>
              <div className="flex flex-col gap-3">
                {localRequests.filter(r => r.company_id === profile.company_id).map(r => (
                  <Card key={r.id}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <span className="text-[14px] font-bold">{r.title}</span>
                          {r.fast_track && <FastTrackPill />}
                        </div>
                        <div className="text-xs text-gray-400 mb-2">{formatDate(r.created_at)} · {requestTypeLabel(r.type)}</div>
                        <div className="text-[13px] text-gray-600">{r.description}</div>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <PriorityTag priority={r.priority} />
                        <StatusBadge status={r.status} />
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </div>

        {showModal && company && (
          <NewRequestModal
            company={company}
            profile={profile}
            onClose={() => { setShowModal(false); router.push('/requests') }}
            defaultType={defaultType}
          />
        )}
      </>
    )
  }

  return (
    <div className="p-9 overflow-y-auto h-full">
      <div className="mb-6">
        <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>{profile.role === 'superadmin' ? 'Superadmin' : 'Project Manager'}</div>
        <h1 className="text-2xl font-extrabold">All Requests</h1>
      </div>

      {localRequests.length === 0 ? <EmptyState message="No requests yet" /> : (
        <div className="flex flex-col gap-3">
          {localRequests.map(r => (
            <Card key={r.id}>
              <div className="flex items-start gap-3.5">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2.5 mb-1.5 flex-wrap">
                    <span className="text-[15px] font-bold">{r.title}</span>
                    <StatusBadge status={r.status} />
                    <PriorityTag priority={r.priority} />
                    {r.fast_track && <FastTrackPill />}
                  </div>
                  <div className="text-[13px] text-gray-400 mb-2">
                    {r.companies?.name} · {r.profiles?.name} · {formatDate(r.created_at)} · <span className="font-medium">{requestTypeLabel(r.type)}</span>
                  </div>
                  <div className="text-[13.5px] text-gray-600">{r.description}</div>
                </div>
                <div className="flex gap-2 flex-shrink-0">
                  <Select value={r.status} onChange={e => updateStatus(r.id, e.target.value)} className="w-36 text-xs">
                    {['Pending Review','Under Review','In Progress','Completed'].map(s => <option key={s} value={s}>{s}</option>)}
                  </Select>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
