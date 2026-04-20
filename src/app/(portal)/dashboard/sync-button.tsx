'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Btn } from '@/components/ui/form'

export function SyncButton() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [tone, setTone] = useState<'ok' | 'warn' | 'err'>('ok')

  const handleSync = async () => {
    setLoading(true); setMessage(null)
    try {
      const res = await fetch('/api/sync/monday', { method: 'POST' })
      const json = await res.json()
      if (!res.ok) {
        setTone('err')
        setMessage(json.error ?? 'Sync failed')
        return
      }

      const { companies_synced = 0, companies_linked = 0, projects_upserted = 0, errors = [], boards = [] } = json
      console.log('[sync-monday]', json)

      if (companies_linked === 0) {
        setTone('warn')
        setMessage('No companies have a Monday board linked. Assign monday_board_id on a company first.')
      } else if (errors.length > 0) {
        setTone('err')
        console.error('Sync errors:', errors)
        setMessage(`Sync returned ${errors.length} error${errors.length === 1 ? '' : 's'} — ${errors[0].message} (see console)`)
      } else if (projects_upserted === 0) {
        setTone('warn')
        const notFound = boards.filter((b: any) => !b.board_found)
        if (notFound.length > 0) {
          setMessage(`Monday returned no board for id(s): ${notFound.map((b: any) => b.board_id).join(', ')}. Check the token has access or the id is correct.`)
        } else {
          setMessage(`Boards found but empty: ${boards.map((b: any) => `${b.board_id} (${b.items_seen} items)`).join(', ')}.`)
        }
      } else {
        setTone('ok')
        setMessage(`Synced ${projects_upserted} projects across ${companies_synced} ${companies_synced === 1 ? 'company' : 'companies'}`)
        router.refresh()
      }
    } catch (e: any) {
      setTone('err')
      setMessage(e.message ?? 'Sync failed')
    } finally {
      setLoading(false)
      setTimeout(() => setMessage(null), 10000)
    }
  }

  const color = tone === 'err' ? 'text-red-600' : tone === 'warn' ? 'text-amber-600' : 'text-gray-500'

  return (
    <div className="flex items-center gap-3">
      {message && <span className={`text-[12.5px] ${color} max-w-[520px]`}>{message}</span>}
      <Btn size="sm" onClick={handleSync} disabled={loading}>
        {loading ? 'Syncing…' : 'Sync Monday'}
      </Btn>
    </div>
  )
}
