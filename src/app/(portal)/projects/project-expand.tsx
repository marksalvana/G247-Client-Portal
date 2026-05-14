'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { StatusBadge } from '@/components/ui/badge'
import { ProgressBar } from '@/components/ui/progress-bar'
import { Btn } from '@/components/ui/form'
import { formatDate } from '@/lib/utils'
import { isCompleted } from '@/lib/monday/helpers'

type FileItem = { name?: string; url?: string; ext?: string }

export type ProjectTask = {
  id?: string | number
  name?: string | null
  status?: string | null
  monday_state?: string | null
  sort_order?: number | null
  created_at?: string | null
  role?: string | null
  task_owner?: string | null
  turnaround_start?: string | null
  turnaround_end?: string | null
  c_approval_files?: FileItem[] | null
  c_approval_feedback?: string | null
  c_amend_files?: FileItem[] | null
  c_approval_status?: string | null
  c_approval_update?: string | null
  c_approver?: string | null
}

export type ProjectForExpand = {
  id: string                         // Supabase uuid — used by the approval API
  monday_item_id?: string | null     // Monday item id — used for live-fetch
  name: string
  status?: string | null
  stage?: string | null
  current_stage?: string | null
  brand?: string | null
  business_unit?: string | null
  contact_name?: string | null
  fast_track?: string | null

  p_kick_off?: string | null
  next_c_review_date?: string | null
  est_end_date?: string | null
  project_email?: string | null
  sla_met?: string | null

  client_v0_review_start?: string | null
  client_v0_review_end?: string | null
  client_v0_approval_wd?: string | null

  fc_end_month_f?: string | null
  act_mtd_f?: string | null
  act_hrs_f?: string | null

  version_number?: string | null
  version_cat?: string | null
  act_hours_td?: string | null

  c_approval_status?: string | null

  tasks?: ProjectTask[]
}

export function ProjectExpand({
  project: initialProject,
  showApprovalActions = false,
  onClose,
}: {
  project: ProjectForExpand
  showApprovalActions?: boolean
  onClose?: () => void
}) {
  const router = useRouter()

  // Live-fetch project detail from Monday. The Supabase row is shown
  // immediately as a fallback; once the API returns we merge the live values
  // on top so detail fields populate regardless of sync / migration state.
  const [live, setLive] = useState<Partial<ProjectForExpand> | null>(null)
  const [liveLoading, setLiveLoading] = useState(false)
  const [liveError, setLiveError] = useState<string | null>(null)

  useEffect(() => {
    const itemId = initialProject?.monday_item_id
    if (!itemId) return
    let cancelled = false
    setLiveLoading(true); setLiveError(null)
    fetch(`/api/monday/project/${itemId}`, { cache: 'no-store' })
      .then(async r => {
        const json = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(json?.error ?? `HTTP ${r.status}`)
        return json
      })
      .then(detail => { if (!cancelled) setLive(detail) })
      .catch(err   => { if (!cancelled) setLiveError(err.message ?? 'Failed to load live data') })
      .finally(()  => { if (!cancelled) setLiveLoading(false) })
    return () => { cancelled = true }
  }, [initialProject?.monday_item_id])

  // Live wins for display fields; Supabase row supplies the uuid `id` (and
  // anything the live fetch doesn't return). We force-keep initialProject.id
  // because the live normaliser returns `id: <monday item id>` and we don't
  // want it to clobber the Supabase UUID — the approval API looks projects
  // up by uuid.
  const project: ProjectForExpand = useMemo(
    () => ({ ...initialProject, ...(live ?? {}), id: initialProject.id }),
    [initialProject, live],
  )

  const tasks = (project.tasks ?? []).filter(t => t?.monday_state === 'active' || !t?.monday_state)
  const total = tasks.length
  const done  = tasks.filter(t => isCompleted(t.status ?? '')).length
  const pct   = total > 0 ? Math.round((done / total) * 100) : 0

  // The "current stage" subitem = first active, non-completed task, sorted by
  // Monday's sort_order (then creation time as a tiebreaker).
  const currentTask: ProjectTask | null = useMemo(() => {
    const open = (project.tasks ?? []).filter(
      t => (t?.monday_state === 'active' || !t?.monday_state) && !isCompleted(t?.status ?? '')
    )
    open.sort((a, b) => {
      const sa = a.sort_order ?? 0
      const sb = b.sort_order ?? 0
      if (sa !== sb) return sa - sb
      const ca = a.created_at ? new Date(a.created_at).getTime() : 0
      const cb = b.created_at ? new Date(b.created_at).getTime() : 0
      return ca - cb
    })
    return open[0] ?? null
  }, [project.tasks])

  const [pending, setPending] = useState(false)
  const [comment, setComment] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [localApproval, setLocalApproval] = useState<string | null | undefined>(project.c_approval_status)

  const submitApproval = async (action: 'approve' | 'reject') => {
    if (action === 'reject' && !comment.trim()) {
      setError('Please add a note explaining the rejection.')
      return
    }
    setPending(true); setError(null)
    try {
      const res = await fetch(`/api/monday/approval/${project.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          comment,
          // Monday id of the subitem we're approving — the "Current Stage"
          // shown in the panel. The API also falls back to first-active if
          // this is missing, but passing it avoids ambiguity.
          subitemId: currentTask?.id ?? null,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error ?? 'Approval action failed')
      setLocalApproval(action === 'approve' ? 'Approved' : 'Rejected')
      setComment('')
      router.refresh()
    } catch (e: any) {
      setError(e.message ?? 'Approval action failed')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[18px] md:text-xl font-extrabold leading-tight break-words">{project.name}</h2>
          {project.brand && <div className="text-[13px] text-gray-500 mt-1">{project.brand}</div>}
          <div className="flex items-center gap-2 mt-3 flex-wrap">
            {project.contact_name && <Chip label={project.contact_name} />}
            {project.fast_track && <Chip label={project.fast_track} highlight={project.fast_track.toLowerCase().includes('fast')} />}
            {liveLoading && (
              <span className="text-[11px] font-semibold text-gray-400 inline-flex items-center gap-1.5">
                <span className="inline-block w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                Loading from Monday…
              </span>
            )}
            {liveError && !liveLoading && (
              <span className="text-[11px] font-semibold text-red-600" title={liveError}>
                Live fetch failed — showing cached data
              </span>
            )}
          </div>
        </div>
        <div className="flex items-start gap-2 flex-shrink-0">
          {onClose && (
            <button onClick={onClose} className="text-gray-300 hover:text-gray-500 text-lg leading-none px-1.5 py-0.5 cursor-pointer">✕</button>
          )}
        </div>
      </div>

      {/* Project meta grid — matches the order on the Monday screenshot. */}
      <Card>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
          <Field label="P. Kick-Off"               value={fmtDate(project.p_kick_off)} />
          <FieldStatus label="Stage"               value={project.stage ?? project.status} />
          <Field label="Next C. Review Date"       value={fmtDate(project.next_c_review_date)} />
          <Field label="Est. End Date"             value={fmtDate(project.est_end_date)} />
          <Field label="🚫 Project Email"          value={project.project_email} mono />
          <Field label="SLA Met?"                  value={project.sla_met} />
          <Field label="Client v0 Review Start"    value={fmtDate(project.client_v0_review_start)} />
          <Field label="Client v0 Approval w.d."   value={project.client_v0_approval_wd} />
          <Field label="Client v0 Review End"      value={fmtDate(project.client_v0_review_end)} />
          <Field label="F/C to end of month"       value={project.fc_end_month_f} />
          <Field label="ACT MTD"                   value={project.act_mtd_f} />
          <Field label="ACT hrs F"                 value={project.act_hrs_f} />
          <Field label="Version #"                 value={project.version_number} />
          <Field label="Version Cat"               value={project.version_cat} />
          <Field label="TBD 🚫 Act. Hours TD"      value={project.act_hours_td} />
        </div>
      </Card>

      {/* Current Stage — subitem detail block */}
      <div>
        <h3 className="text-[16px] font-extrabold mb-3">Current Stage</h3>
        {currentTask ? (
          <Card>
            <h4 className="text-[15px] font-bold mb-4">{currentTask.name ?? 'Untitled stage'}</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
              <FieldRoleBadge label="🚫 Role"         value={currentTask.role} />
              <Field        label="Task Owner"        value={currentTask.task_owner} />
              <Field        label="⏱ Turnaround Timeline" value={fmtDateRange(currentTask.turnaround_start, currentTask.turnaround_end)} />
              <Field        label="🚫 Project Email"  value={project.project_email} mono />
              <FieldFiles   label="C. Approval Files" files={currentTask.c_approval_files ?? []} />
              <Field        label="C. Approval Feedback" value={currentTask.c_approval_feedback} />
              <FieldFiles   label="C. Amend Files"    files={currentTask.c_amend_files ?? []} />
              <Field        label="C. Approval Status" value={localApproval ?? currentTask.c_approval_status} />
              <Field        label="C. Approval update" value={fmtDate(currentTask.c_approval_update)} />
              <Field        label="C. Approver"       value={currentTask.c_approver} />
            </div>
          </Card>
        ) : (
          <Card>
            <div className="text-[13.5px] text-gray-400">No active stage — every task is complete or archived.</div>
          </Card>
        )}
      </div>

      {/* Tasks rollup — count only, no per-row breakdown. */}
      <Card>
        <div className="flex items-center justify-between mb-2">
          <div className="text-[11px] font-bold uppercase tracking-[0.8px] text-gray-400">Tasks</div>
          <div className="text-[13px] font-semibold">
            {done} / {total} complete
          </div>
        </div>
        <ProgressBar value={pct} height={5} />
      </Card>

      {/* Approval actions (Approvals page only). One comment field drives
          both buttons — the API writes it to the active subitem's
          C. Approval Feedback and stamps the actor as C. Approver. */}
      {showApprovalActions && (
        <Card>
          {error && <div className="text-[12.5px] text-red-600 mb-3">{error}</div>}
          <div className="flex flex-col gap-2.5">
            <label className="text-[11px] font-bold text-gray-400 uppercase tracking-[0.8px]">
              Comment <span className="text-gray-300">(optional for Approve, required for Reject)</span>
            </label>
            <textarea
              value={comment}
              onChange={e => setComment(e.target.value)}
              placeholder="Notes for the G247 team — they'll appear on the project as C. Approval Feedback…"
              rows={3}
              className="w-full px-3 py-2 border-[1.5px] border-[#e8e6e3] rounded-lg text-[13.5px] outline-none focus:border-[#D42020] resize-y"
              disabled={pending}
            />
            <div className="flex justify-end gap-2.5">
              <Btn variant="secondary" onClick={() => submitApproval('reject')} disabled={pending}>
                {pending ? '…' : 'Reject'}
              </Btn>
              <Btn onClick={() => submitApproval('approve')} disabled={pending}>
                {pending ? 'Submitting…' : 'Approve'}
              </Btn>
            </div>
          </div>
        </Card>
      )}
    </div>
  )
}

// ── Pieces ─────────────────────────────────────────────────────────────────

function Chip({ label, highlight }: { label: string; highlight?: boolean }) {
  return (
    <span
      className="text-[11.5px] font-semibold px-2.5 py-0.5 rounded-full border"
      style={highlight
        ? { background: 'rgba(212,32,32,0.08)', borderColor: 'rgba(212,32,32,0.25)', color: '#D42020' }
        : { background: 'white', borderColor: '#e8e6e3', color: '#1a1a1a' }
      }
    >
      {label}
    </span>
  )
}

function Field({ label, value, mono }: { label: string; value?: string | null; mono?: boolean }) {
  return (
    <div>
      <div className="text-[11px] font-bold text-gray-400 uppercase tracking-[0.8px] mb-1">{label}</div>
      <div className={`text-[13.5px] ${mono ? 'font-mono break-all' : ''} ${value ? 'text-gray-700' : 'text-gray-300'}`}>
        {value && value.length > 0 ? value : '—'}
      </div>
    </div>
  )
}

// Stage field: renders the value as a status badge instead of plain text so
// it visually mirrors Monday's "3a. On Approval" pill.
function FieldStatus({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <div className="text-[11px] font-bold text-gray-400 uppercase tracking-[0.8px] mb-1">{label}</div>
      {value ? <StatusBadge status={value} /> : <div className="text-[13.5px] text-gray-300">—</div>}
    </div>
  )
}

// Role field: same status-pill treatment but green-tinted to match Monday.
function FieldRoleBadge({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <div className="text-[11px] font-bold text-gray-400 uppercase tracking-[0.8px] mb-1">{label}</div>
      {value ? (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11.5px] font-bold bg-green-100 text-green-700">
          {value}
        </span>
      ) : (
        <div className="text-[13.5px] text-gray-300">—</div>
      )}
    </div>
  )
}

function FieldFiles({ label, files }: { label: string; files: FileItem[] }) {
  return (
    <div>
      <div className="text-[11px] font-bold text-gray-400 uppercase tracking-[0.8px] mb-1">{label}</div>
      {files.length === 0 ? (
        <div className="text-[13.5px] text-gray-300">—</div>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {files.map((f, i) => (
            <a
              key={`${f.url}-${i}`}
              href={f.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#e8e6e3] rounded-lg text-[12.5px] font-medium hover:border-[#D42020] hover:text-[#D42020] transition-colors no-underline text-gray-700 max-w-full"
            >
              <span className="text-[11px] uppercase font-mono text-gray-400">{f.ext ?? 'file'}</span>
              <span className="truncate max-w-[180px]">{f.name ?? 'file'}</span>
              <span>↗</span>
            </a>
          ))}
        </div>
      )}
    </div>
  )
}

function fmtDate(date?: string | null) {
  if (!date) return null
  return formatDate(date, { day: 'numeric', month: 'short', year: 'numeric' })
}

function fmtDateRange(start?: string | null, end?: string | null) {
  const s = fmtDate(start)
  const e = fmtDate(end)
  if (s && e) return `${s} – ${e}`
  return s ?? e ?? null
}
