'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Card } from '@/components/ui/card'
import { StatusBadge } from '@/components/ui/badge'
import { Btn } from '@/components/ui/form'
import { formatDate, formatCurrency } from '@/lib/utils'

export function QuotesClient({ profile, quotes }: { profile: any; quotes: any[] }) {
  const router = useRouter()
  const [localQuotes, setLocalQuotes] = useState(quotes)

  const approve = async (id: string) => {
    const supabase = createClient()
    await supabase.from('quotes').update({ status: 'Approved' }).eq('id', id)
    setLocalQuotes(localQuotes.map(q => q.id === id ? { ...q, status: 'Approved' } : q))
  }

  return (
    <div className="p-9 overflow-y-auto h-full">
      <div className="mb-6">
        <h1 className="text-2xl font-extrabold">Quotes & Estimates</h1>
      </div>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-4">
        {localQuotes.map(q => (
          <Card key={q.id}>
            <div className="flex justify-between items-start mb-3">
              <div className="text-[11px] font-bold uppercase tracking-[1px]" style={{ color: '#D42020' }}>Quote #{q.id.slice(0,8).toUpperCase()}</div>
              <StatusBadge status={q.status} />
            </div>
            {q.companies && (
              <div className="text-xs text-gray-400 mb-1">{q.companies.name}</div>
            )}
            <div className="text-[17px] font-bold mb-2">{q.title}</div>
            <div className="text-[32px] font-extrabold mb-3" style={{ color: q.status === 'Approved' ? '#22a861' : '#D42020' }}>
              {formatCurrency(q.amount)}
            </div>

            <div className="border-t border-[#e8e6e3] pt-2.5 mb-3">
              {(q.quote_items ?? []).map((item: any) => (
                <div key={item.id} className="flex justify-between text-[13px] mb-1">
                  <span>{item.description}</span>
                  <span className="font-semibold">{formatCurrency(item.qty * item.rate)}</span>
                </div>
              ))}
            </div>

            <div className="flex justify-between text-xs text-gray-400 mb-3.5">
              <span>Issued {formatDate(q.issued_date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
              {q.expires_date && <span>Expires {formatDate(q.expires_date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>}
            </div>

            {q.status === 'Awaiting Approval' && (
              <div className="flex gap-2">
                <Btn className="flex-1" onClick={() => approve(q.id)}>✓ Approve</Btn>
                <Btn variant="secondary" onClick={() => {}}>Request Changes</Btn>
              </div>
            )}
            {q.status === 'Approved' && (
              <div className="px-3 py-2 bg-green-50 rounded-lg text-[13px] font-semibold text-green-700 text-center">✓ Approved</div>
            )}
          </Card>
        ))}
      </div>
    </div>
  )
}
