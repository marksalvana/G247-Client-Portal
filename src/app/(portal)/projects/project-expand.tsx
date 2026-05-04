'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { StatusBadge } from '@/components/ui/badge'
import { ProgressBar } from '@/components/ui/progress-bar'
import { Btn } from '@/components/ui/form'
import { formatDate } from '@/lib/utils'
import { isCompleted } from '@/lib/monday/helpers'

type FileItem = { name?: string; url?: string; ext?: string }

export type ProjectForExpand = {
  id: string
  name: string
  status?: string | null
  stage?: string | null
  current_stage?: string | null
  next_c_review_date?: string | null
  est_end_date?: string | null
  est_hours_to_complete?: string | null
  project_email?: string | null
  q_files?: FileItem[] | null
  c_approval_status?: string | null
  c_approval_files?: FileItem[] | null
  client_submission_files?: FileItem[] | null
  contact_name?: string | null
  fast_track?: string | null
  brand?: string | null
  business_unit?: string | null
  tasks?: { status?: string | null; monday_state?: string | null }[]
}

export function ProjectExpand({
  project,
  showApprovalActions = false,
  onClose,
}: {
  project: ProjectForExpand
  showApprovalActions?: boolean
  onClose?: () => void
}) {
  const router = useRouter()

  const tasks = (project.tasks ?? []).filter(t => t?.monday_state === 'active' || !t?.monday_state)
  const total = tasks.length
  const done  = tasks.filter(t => isCompleted(t.status ?? '')).length
  const pct   = total > 0 ? Math.round((done / total) * 100) : 0

  const [pending, setPending] = useState(false)
  const [showRejectInput, setShowRejectInput] = useState(false)
  const [rejectComment, setRejectComment] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [localApproval, setLocalApproval] = useState<string | null | undefined>(project.c_approval_status)

  const submitApproval = async (action: 'approve' | 'reject', comment?: string) => {
    setPending(true); setError(null)
    try {
      const res = await fetch(`/api/monday/approval/${project.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, comment }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error ?? 'Approval action failed')
      setLocalApproval(action === 'approve' ? 'Approved' : 'Rejected')
      setShowRejectInput(false); setRejectComment('')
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
          <div className="flex items-center gap-2 mt-2 flex-wrap">
            {project.contact_name && <Chip label={project.contact_name} />}
            {project.fast_track && <Chip label={project.fast_track} highlight={project.fast_track.toLowerCase().includes('fast')} />}
            {project.brand && <Chip label={project.brand} />}
          </div>
        </div>
        <div className="flex items-start gap-2 flex-shrink-0">
          {(project.status || project.stage) && <StatusBadge status={project.stage ?? project.status ?? ''} />}
          {onClose && (
            <button onClick={onClose} className="text-gray-300 hover:text-gray-500 text-lg leading-none px-1.5 py-0.5 cursor-pointer">✕</button>
          )}
        </div>
      </div>

      {/* Field grid */}
      <Card>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
          <Field label="Stage"               value={project.stage ?? project.status} />
          <Field label="Current Stage"       value={project.current_stage} />
          <Field label="Next C. Review Date" value={formatDateOrNull(project.next_c_review_date)} />
          <Field label="Est. End Date"       value={formatDateOrNull(project.est_end_date)} />
          <Field label="🚫 Est. Hours to Complete" value={project.est_hours_to_complete} />
          <Field label="🚫 Project Email"    value={project.project_email} mono />
          <FieldFiles label="🚫 Q. Files"             files={project.q_files ?? []} />
          <Field label="C. Approval Status"  value={localApproval ?? project.c_approval_status} />
          <FieldFiles label="C. Approval files"       files={project.c_approval_files ?? []} />
          <FieldFiles label="Client Submission Files" files={project.client_submission_files ?? []} />
        </div>
      </Card>

      {/* Subitem rollup (count only — no individual rows) */}
      <Card>
        <div className="flex items-center justify-between mb-2">
          <div className="text-[11px] font-bold uppercase tracking-[0.8px] text-gray-400">Tasks</div>
          <div className="text-[13px] font-semibold">
            {done} / {total} complete
          </div>
        </div>
        <ProgressBar value={pct} height={5} />
      </Card>

      {/* Approval actions (Approvals page only) */}
      {showApprovalActions && (
        <Card>
          {error && <div className="text-[12.5px] text-red-600 mb-3">{error}</div>}
          {showRejectInput ? (
            <div className="flex flex-col gap-2.5">
              <textarea
                value={rejectComment}
                onChange={e => setRejectComment(e.target.value)}
                placeholder="Reason for rejection (visible on Monday)…"
                rows={3}
                className="w-full px-3 py-2 border-[1.5px] border-[#e8e6e3] rounded-lg text-[13.5px] outline-none focus:border-[#D42020] resize-y"
              />
              <div className="flex justify-end gap-2.5">
                <Btn variant="secondary" onClick={() => { setShowRejectInput(false); setRejectComment('') }} disabled={pending}>Cancel</Btn>
                <Btn variant="danger" onClick={() => submitApproval('reject', rejectComment)} disabled={pending || !rejectComment.trim()}>
                  {pending ? 'Submitting…' : 'Submit rejection'}
                </Btn>
              </div>
            </div>
          ) : (
            <div className="flex justify-end gap-2.5">
              <Btn variant="secondary" onClick={() => setShowRejectInput(true)} disabled={pending}>Reject</Btn>
              <Btn onClick={() => submitApproval('approve')} disabled={pending}>
                {pending ? 'Approving…' : 'Approve'}
              </Btn>
            </div>
          )}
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

function formatDateOrNull(date?: string | null) {
  if (!date) return null
  return formatDate(date, { day: 'numeric', month: 'short', year: 'numeric' })
}
