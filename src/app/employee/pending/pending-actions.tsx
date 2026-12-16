'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export function RequestAccessButton() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <>
      <button disabled={busy} onClick={async () => {
        setBusy(true); setError(null)
        const res = await fetch('/api/employee/access-request', { method: 'POST' })
        if (!res.ok) { setError((await res.json().catch(() => ({}))).error ?? 'Request failed'); setBusy(false); return }
        router.refresh()
      }} className="w-full py-3 rounded-lg font-bold text-[14px] text-white cursor-pointer disabled:opacity-60" style={{ background: '#D42020' }}>
        {busy ? 'Sending…' : 'Request access'}
      </button>
      {error && <div className="text-[12.5px] text-red-400">{error}</div>}
    </>
  )
}

export function SignOutButton() {
  const router = useRouter()
  return (
    <button onClick={async () => { await createClient().auth.signOut(); router.push('/'); router.refresh() }}
      className="w-full py-2.5 rounded-lg text-[13px] font-semibold cursor-pointer border hover:text-white transition-colors"
      style={{ color: 'rgba(255,255,255,0.55)', borderColor: 'rgba(255,255,255,0.12)' }}>
      Sign out
    </button>
  )
}
