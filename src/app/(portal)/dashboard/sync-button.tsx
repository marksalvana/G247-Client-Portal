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

  // Hard safety cap: 200 pages × 200 items = 40k items per company.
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

type Phase = 'idle' | 'items' | 'subitems' | 'done'

export function SyncButton() {
  const router = useRouter()
  const [phase, setPhase] = useState<Phase>('idle')
  const [itemsProgress, setItemsProgress] = useState<{ done: number; total: number } | null>(null)
  const [subProgress, setSubProgress] = useState<{ done: number; total: number } | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [tone, setTone] = useState<'ok' | 'warn' | 'err'>('ok')

  const handleSync = async () => {
    setPhase('items'); setMessage(null); setItemsProgress(null); setSubProgress(null)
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

      setItemsProgress({ done: 0, total: list.length })

      // Phase 1: items only. Each company loops its own pages so no single
      // server-side call is bound by the 60s Vercel cap.
      let done = 0
      const results = await Promise.all(list.map(async (c) => {
        const r = await syncOneCompany(c.id, () => { /* could surface per-page progress later */ })
        done += 1
        setItemsProgress({ done, total: list.length })
        return { company: c, ...r }
      }))

      const failures = results.filter(r => !r.ok) as { company: any; ok: false; error: string; projects_upserted: number; tasks_upserted: number; errors: any[] }[]
      const successes = results.filter(r => r.ok) as { company: any; ok: true; projects_upserted: number; tasks_upserted: number; errors: any[] }[]
      const projectsTotal = successes.reduce((n, r) => n + (r.projects_upserted ?? 0), 0)
      const innerErrors = successes.flatMap(r => r.errors ?? [])

      console.log('[sync-monday] items phase results', results)

      if (failures.length > 0 || innerErrors.length > 0) {
        setTone(failures.length > 0 ? 'err' : 'err')
        const msg = failures.length > 0
          ? `${failures.length} of ${list.length} companies failed. First: ${failures[0].company.name} — ${failures[0].error}`
          : `Synced ${projectsTotal} projects with ${innerErrors.length} error${innerErrors.length === 1 ? '' : 's'}: ${innerErrors[0].message}`
        setMessage(msg)
        // Don't proceed to subitem sweep on failure — user can retry.
        setPhase('done')
        return
      }

      if (projectsTotal === 0) {
        setTone('warn')
        setMessage('All companies synced but no projects returned. Check the Monday board IDs and token access.')
        setPhase('done')
        return
      }

      // Phase 2: subitems per project. Tracked in the button so the user
      // sees tasks/progress bars rebuild in real time.
      setPhase('subitems'); router.refresh()
      const { data: projects } = await supabase
        .from('projects')
        .select('id, monday_item_id')
        .in('company_id', list.map(c => c.id))
        .not('monday_item_id', 'is', null)
        .neq('monday_state', 'deleted')

      const pList = projects ?? []
      setSubProgress({ done: 0, total: pList.length })

      const batch = 8
      let subDone = 0
      for (let i = 0; i < pList.length; i += batch) {
        await Promise.all(pList.slice(i, i + batch).map(async (p) => {
          try {
            await fetch(`/api/sync/monday/project/${p.id}/subitems`, { method: 'POST' })
          } catch (err) {
            console.warn('[subitems sync] failed for', p.id, err)
          } finally {
            subDone += 1
            setSubProgress({ done: subDone, total: pList.length })
          }
        }))
      }

      setTone('ok')
      setMessage(`Synced ${projectsTotal} projects + ${pList.length} project${pList.length === 1 ? '' : 's'} of tasks across ${successes.length} ${successes.length === 1 ? 'company' : 'companies'}`)
      router.refresh()
    } catch (e: any) {
      setTone('err')
      setMessage(e.message ?? 'Sync failed')
    } finally {
      setPhase('done')
      setItemsProgress(null); setSubProgress(null)
      setTimeout(() => { setMessage(null); setPhase('idle') }, 15000)
    }
  }

  const color = tone === 'err' ? 'text-red-600' : tone === 'warn' ? 'text-amber-600' : 'text-gray-500'
  const loading = phase === 'items' || phase === 'subitems'

  let label = 'Sync Monday'
  if (phase === 'items')    label = itemsProgress ? `Projects ${itemsProgress.done}/${itemsProgress.total}…`  : 'Syncing projects…'
  if (phase === 'subitems') label = subProgress   ? `Tasks ${subProgress.done}/${subProgress.total}…`        : 'Syncing tasks…'

  return (
    <div className="flex items-center gap-3">
      {message && <span className={`text-[12.5px] ${color} max-w-[520px]`}>{message}</span>}
      <Btn size="sm" onClick={handleSync} disabled={loading}>{label}</Btn>
    </div>
  )
}
