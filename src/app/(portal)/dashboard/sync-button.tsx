'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Btn } from '@/components/ui/form'

export function SyncButton() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const handleSync = async () => {
    setLoading(true); setMessage(null)
    try {
      const res = await fetch('/api/sync/monday', { method: 'POST' })
      const json = await res.json()
      if (!res.ok) {
        setMessage(json.error ?? 'Sync failed')
      } else {
        setMessage(`Synced ${json.projects_upserted} projects across ${json.companies_synced} ${json.companies_synced === 1 ? 'company' : 'companies'}`)
        router.refresh()
      }
    } catch (e: any) {
      setMessage(e.message ?? 'Sync failed')
    } finally {
      setLoading(false)
      setTimeout(() => setMessage(null), 5000)
    }
  }

  return (
    <div className="flex items-center gap-3">
      {message && <span className="text-[12.5px] text-gray-500">{message}</span>}
      <Btn size="sm" onClick={handleSync} disabled={loading}>
        {loading ? 'Syncing…' : 'Sync Monday'}
      </Btn>
    </div>
  )
}
