'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card } from '@/components/ui/card'
import { StatusBadge } from '@/components/ui/badge'
import { Btn } from '@/components/ui/form'
import { formatDate } from '@/lib/utils'

export function ApprovalsClient({ profile, approvals }: { profile: any; approvals: any[] }) {
  const [local, setLocal] = useState(approvals)

  const update = async (id: string, status: string) => {
    const supabase = createClient()
    await supabase.from('approvals').update({ status }).eq('id', id)
    setLocal(local.map(a => a.id === id ? { ...a, status } : a))
  }

  return (
    <div className="p-9 overflow-y-auto h-full">
      <div className="mb-6">
        <h1 className="text-2xl font-extrabold">Approvals</h1>
      </div>

      <div className="flex flex-col gap-3">
        {local.map(a => (
          <Card key={a.id}>
            <div className="flex items-center gap-4">
              {/* Preview placeholder */}
              <div className="w-22 h-16 rounded-lg flex-shrink-0 flex items-center justify-center text-[9px] font-mono text-gray-300" style={{ background: 'repeating-linear-gradient(45deg,#f0eeed,#f0eeed 4px,#e8e6e3 4px,#e8e6e3 8px)', minWidth: 88 }}>
                preview
              </div>

              <div className="flex-1">
                <div className="flex items-center gap-2.5 mb-1">
                  <span className="text-[15px] font-bold">{a.title}</span>
                  <StatusBadge status={a.status} />
                </div>
                <div className="text-[12.5px] text-gray-400">
                  {a.type} · {a.projects?.name} · Submitted {formatDate(a.created_at, { day: 'numeric', month: 'short', year: 'numeric' })}
                </div>
              </div>

              {a.status === 'Pending' && (
                <div className="flex gap-2 flex-shrink-0">
                  <Btn variant="success" onClick={() => update(a.id, 'Approved')}>✓ Approve</Btn>
                  <Btn variant="secondary" onClick={() => update(a.id, 'Changes Requested')}>Request Changes</Btn>
                  {a.sites?.bugherd_url && (
                    <a href={a.sites.bugherd_url} target="_blank" rel="noopener noreferrer"
                      className="px-4 py-2 border-[1.5px] rounded-lg text-[13px] font-semibold no-underline transition-colors hover:bg-red-50"
                      style={{ borderColor: '#D42020', color: '#D42020' }}>
                      View in BugHerd ↗
                    </a>
                  )}
                </div>
              )}
              {a.status !== 'Pending' && <StatusBadge status={a.status} />}
            </div>
          </Card>
        ))}
      </div>
    </div>
  )
}
