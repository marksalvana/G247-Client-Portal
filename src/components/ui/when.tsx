'use client'

import { useSyncExternalStore } from 'react'
import { fmtShort } from '@/lib/lms/shared'
import { fmtAgo } from '@/lib/discussions/shared'

// A timestamp in the viewer's own timezone (date + time, or date only).
// The server renders in its own timezone (UTC in production), which can be a
// different day for Australian users, so the server/hydration render is
// provisional and the browser re-renders it after mount. The key change
// swaps in a fresh node: with suppressHydrationWarning React keeps the
// server's text rather than patching it.
const noopSubscribe = () => () => {}
// false while rendering on the server and hydrating, true afterwards.
const useHydrated = () => useSyncExternalStore(noopSubscribe, () => true, () => false)

// `ago` shows relative time ("3h ago") once in the browser; the server render
// shows the date (relative time depends on the clock, so it can't match).
export function When({ iso, dateOnly = false, ago = false }: { iso: string; dateOnly?: boolean; ago?: boolean }) {
  const local = useHydrated()
  const full = new Date(iso).toLocaleString('en-AU', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
  const text = ago ? (local ? fmtAgo(iso) : fmtShort(iso)) : dateOnly ? fmtShort(iso) : full
  return <time key={local ? 'local' : 'server'} dateTime={iso} title={ago && local ? full : undefined} suppressHydrationWarning>{text}</time>
}
