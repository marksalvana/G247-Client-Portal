'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Btn } from '@/components/ui/form'

type PageStats = {
  items_processed: number
  projects_upserted: number
  tasks_upserted: number
  errors: { company_id: string; message: string }[]
}

async function syncOneCompany(
  companyId: string,
  onPage: (stats: PageStats & { cursor: string | null; done: boolean }) => void,
) {
  let cursor: string | null = null
  let projectsTotal = 0
  let tasksTotal = 0
  const allErrors: { company_id: string; message: string }[] = []

  // Hard safety cap: 200 pages × 50 items = 10k items per company.
  for (let guard = 0; guard < 200; guard++) {
    const url = cursor
      ? `/api/sync/monday/${companyId}/page?cursor=${encodeURIComponent(cursor)}`
      : `/api/sync/monday/${companyId}/page`
    const res = await fetch(url, { method: 'POST' })
    const raw = await res.text()
    let parsed: any
    try { parsed = JSON.parse(raw) } catch { parsed = null }
    if (!res.ok) {
      const msg = parsed?.error
        ?? (res.status === 504 || /timeout|timed out|gateway/i.test(raw)
              ? 'Function timeout (page too large — reduce page size)'
              : `HTTP ${res.status}`)
      return { ok: false as const, error: msg, projects_upserted: projectsTotal, tasks_upserted: tasksTotal, errors: allErrors }
    }

    projectsTotal += parsed.projects_upserted ?? 0
    tasksTotal    += parsed.tasks_upserted ?? 0
    if (Array.isArray(parsed.errors)) allErrors.push(...parsed.errors)
    onPage({
      items_processed:   parsed.items_processed ?? 0,
      projects_upserted: parsed.projects_upserted ?? 0,
      tasks_upserted:    parsed.tasks_upserted ?? 0,
      errors:            parsed.errors ?? [],
      cursor:            parsed.cursor ?? null,
      done:              !!parsed.done,
    })

    if (parsed.done || !parsed.cursor) break
    cursor = parsed.cursor
  }

  return { ok: true as const, projects_upserted: projectsTotal, tasks_upserted: tasksTotal, errors: allErrors }
}

export function SyncButton() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [tone, setTone] = useState<'ok' | 'warn' | 'err'>('ok')

  const handleSync = async () => {
    setLoading(true); setMessage(null); setProgress(null)
    try {
      const supabase = createClient()
      const { data: companies, error: listErr } = await supabase
        .from('companies')
        .select('id, name')
        .not('monday_board_id', 'is', null)

      if (listErr) { setTone('err'); setMessage(listErr.message); return }
      const list = companies ?? []
      if (list.length === 0) {
        setTone('warn')
        setMessage('No companies have a Monday board linked. Assign monday_board_id on a company first.')
        return
      }

      setProgress({ done: 0, total: list.length })

      // Phase 1: items only. Each company loops its own pages so no single
      // server-side call is bound by the 60s Vercel cap.
      let done = 0
      const results = await Promise.all(list.map(async (c) => {
        const r = await syncOneCompany(c.id, () => { /* could surface per-page progress later */ })
        done += 1
        setProgress({ done, total: list.length })
        return { company: c, ...r }
      }))

      // Phase 2: subitems per project, in parallel batches of 8. Fire-and-
      // forget — we don't block the success message on this. Errors are
      // logged but don't fail the sync UX.
      ;(async () => {
        const { data: projects } = await supabase
          .from('projects')
          .select('id, monday_item_id')
          .in('company_id', list.map(c => c.id))
          .not('monday_item_id', 'is', null)
          .neq('monday_state', 'deleted')
        const batch = 8
        const pList = projects ?? []
        for (let i = 0; i < pList.length; i += batch) {
          await Promise.all(pList.slice(i, i + batch).map(p =>
            fetch(`/api/sync/monday/project/${p.id}/subitems`, { method: 'POST' })
              .catch(err => console.warn('[subitems sync] failed for', p.id, err))
          ))
        }
        console.log('[sync-monday] subitems sweep complete')
        router.refresh()
      })()

      const failures = results.filter(r => !r.ok) as { company: any; ok: false; error: string; projects_upserted: number; tasks_upserted: number; errors: any[] }[]
      const successes = results.filter(r => r.ok) as { company: any; ok: true; projects_upserted: number; tasks_upserted: number; errors: any[] }[]
      const projectsTotal = successes.reduce((n, r) => n + (r.projects_upserted ?? 0), 0)
      const innerErrors = successes.flatMap(r => r.errors ?? [])

      console.log('[sync-monday] results', results)

      if (failures.length > 0) {
        setTone('err')
        setMessage(`${failures.length} of ${list.length} companies failed. First: ${failures[0].company.name} — ${failures[0].error}`)
      } else if (innerErrors.length > 0) {
        setTone('err')
        setMessage(`Synced ${projectsTotal} projects with ${innerErrors.length} error${innerErrors.length === 1 ? '' : 's'}: ${innerErrors[0].message}`)
      } else if (projectsTotal === 0) {
        setTone('warn')
        setMessage('All companies synced but no projects returned. Check the Monday board IDs and token access.')
      } else {
        setTone('ok')
        setMessage(`Synced ${projectsTotal} projects across ${successes.length} ${successes.length === 1 ? 'company' : 'companies'}`)
        router.refresh()
      }
    } catch (e: any) {
      setTone('err')
      setMessage(e.message ?? 'Sync failed')
    } finally {
      setLoading(false)
      setProgress(null)
      setTimeout(() => setMessage(null), 15000)
    }
  }

  const color = tone === 'err' ? 'text-red-600' : tone === 'warn' ? 'text-amber-600' : 'text-gray-500'

  return (
    <div className="flex items-center gap-3">
      {message && <span className={`text-[12.5px] ${color} max-w-[520px]`}>{message}</span>}
      <Btn size="sm" onClick={handleSync} disabled={loading}>
        {loading
          ? (progress ? `Syncing ${progress.done}/${progress.total}…` : 'Syncing…')
          : 'Sync Monday'}
      </Btn>
    </div>
  )
}
