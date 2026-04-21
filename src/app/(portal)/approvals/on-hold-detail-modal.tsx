'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Modal } from '@/components/ui/modal'
import { StatusBadge } from '@/components/ui/badge'
import { ProgressBar } from '@/components/ui/progress-bar'
import { Btn } from '@/components/ui/form'
import { Avatar } from '@/components/ui/avatar'
import { formatDate } from '@/lib/utils'
import { isCompleted } from '@/lib/monday/helpers'

type MondayAsset = {
  id: string
  name: string
  url?: string
  public_url?: string
  file_extension?: string
  uploaded_by?: { name?: string }
  created_at?: string
}

export function OnHoldDetailModal({ profile, project, onClose, onCommentAdded }: {
  profile: any
  project: any
  onClose: () => void
  onCommentAdded: (comment: any) => void
}) {
  const [text, setText] = useState('')
  const [posting, setPosting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [files, setFiles] = useState<MondayAsset[] | null>(null)
  const [filesError, setFilesError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const res = await fetch(`/api/monday/files/${project.id}`)
        const json = await res.json()
        if (cancelled) return
        if (!res.ok) {
          setFilesError(json.error ?? 'Failed to load files')
          setFiles([])
        } else {
          setFiles(json.files ?? [])
        }
      } catch (e: any) {
        if (!cancelled) {
          setFilesError(e.message ?? 'Failed to load files')
          setFiles([])
        }
      }
    }
    load()
    return () => { cancelled = true }
  }, [project.id])

  const post = async () => {
    if (!text.trim() || posting) return
    setPosting(true); setError(null)
    const body = text.trim()
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('project_comments')
        .insert({ project_id: project.id, user_id: profile.id, text: body })
        .select('id, text, created_at, profiles:user_id(name, avatar_initials)')
        .single()
      if (error) throw error
      onCommentAdded(data)
      setText('')

      // Best-effort mirror to Monday.com as an item update.
      fetch('/api/monday/updates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: 'project', id: project.id, text: body }),
      }).catch(() => {})
    } catch (e: any) {
      setError(e.message ?? 'Failed to post comment')
    } finally {
      setPosting(false)
    }
  }

  const comments = project.project_comments ?? []
  const tasks = project.tasks ?? []

  return (
    <Modal title={project.name} subtitle={project.category} onClose={onClose} width={720}>
      <div className="p-6 flex flex-col gap-5">
        <div className="flex items-center gap-3 text-[12.5px] text-gray-500 flex-wrap">
          <StatusBadge status={project.status} />
          {project.companies?.name && <span>{project.companies.name}</span>}
          {project.due_date && <span>· Due {formatDate(project.due_date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>}
        </div>

        <div>
          <div className="flex items-center gap-3">
            <ProgressBar value={project.progress ?? 0} height={5} />
            <span className="text-[13px] font-bold">{project.progress ?? 0}%</span>
          </div>
        </div>

        {project.description && (
          <p className="text-[13.5px] text-gray-600 whitespace-pre-wrap">{project.description}</p>
        )}

        {/* Tasks */}
        {tasks.length > 0 && (
          <section>
            <div className="text-[11px] font-bold uppercase tracking-[0.8px] text-gray-400 mb-2.5">Tasks</div>
            <div className="flex flex-col gap-1.5">
              {tasks.map((t: any) => (
                <div key={t.id} className="flex items-center gap-3 py-2 border-b border-[#e8e6e3] last:border-0">
                  <div className={`w-4 h-4 rounded-full flex-shrink-0 ${isCompleted(t.status) ? 'bg-[#22a861]' : 'bg-[#e8e6e3]'}`} />
                  <span className={`flex-1 text-[13.5px] ${isCompleted(t.status) ? 'line-through text-gray-400' : ''}`}>{t.name}</span>
                  <StatusBadge status={t.status} />
                  {t.due_date && <span className="text-[11.5px] text-gray-400">{formatDate(t.due_date, { day: 'numeric', month: 'short' })}</span>}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Files */}
        <section>
          <div className="text-[11px] font-bold uppercase tracking-[0.8px] text-gray-400 mb-2.5">Project files</div>
          {files === null && <div className="text-[13px] text-gray-400 italic">Loading files…</div>}
          {files !== null && files.length === 0 && !filesError && (
            <div className="text-[13px] text-gray-400">No files attached in Monday.com yet.</div>
          )}
          {filesError && <div className="text-[13px] text-red-600">{filesError}</div>}
          {files && files.length > 0 && (
            <div className="flex flex-col gap-1.5">
              {files.map(f => (
                <a key={f.id} href={f.public_url ?? f.url} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-3 px-3 py-2 rounded-lg border border-[#e8e6e3] hover:border-[#D42020] hover:bg-red-50/30 transition-colors text-[13.5px]">
                  <span className="text-gray-400 uppercase text-[11px] font-mono w-10">{f.file_extension ?? 'file'}</span>
                  <span className="flex-1 font-medium truncate">{f.name}</span>
                  {f.uploaded_by?.name && <span className="text-[11.5px] text-gray-400">{f.uploaded_by.name}</span>}
                  <span className="text-[#D42020] text-[12px] font-semibold">Open ↗</span>
                </a>
              ))}
            </div>
          )}
        </section>

        {/* Comments */}
        <section>
          <div className="text-[11px] font-bold uppercase tracking-[0.8px] text-gray-400 mb-2.5">Comments</div>
          {comments.length === 0 && <div className="text-[13px] text-gray-400 mb-3">No comments yet. Leave the first one below.</div>}
          <div className="flex flex-col gap-2 mb-3">
            {comments.map((c: any) => (
              <div key={c.id} className="flex gap-2.5">
                <Avatar initials={c.profiles?.avatar_initials ?? '??'} size="sm" color="#2563eb" />
                <div className="flex-1 bg-[#f5f4f2] rounded-lg px-3.5 py-2.5">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-[13px] font-semibold">{c.profiles?.name ?? 'Unknown'}</span>
                    <span className="text-[11px] text-gray-400">{formatDate(c.created_at, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span>
                  </div>
                  <div className="text-[13.5px] whitespace-pre-wrap">{c.text}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2">
            <textarea
              value={text}
              onChange={e => setText(e.target.value)}
              placeholder="Leave feedback for the project team…"
              rows={3}
              className="w-full px-3 py-2 border-[1.5px] border-[#e8e6e3] rounded-lg text-[13.5px] outline-none focus:border-[#D42020] resize-y"
            />
            {error && <div className="text-[12px] text-red-600">{error}</div>}
            <div className="flex justify-end">
              <Btn size="sm" onClick={post} disabled={posting || !text.trim()}>
                {posting ? 'Posting…' : 'Post comment'}
              </Btn>
            </div>
          </div>
        </section>
      </div>
    </Modal>
  )
}
