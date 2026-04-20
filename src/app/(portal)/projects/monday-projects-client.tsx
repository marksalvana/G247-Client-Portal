'use client'

import { useState } from 'react'
import { Card } from '@/components/ui/card'

function statusColor(text: string) {
  const t = text?.toLowerCase() ?? ''
  if (t.includes('done') || t.includes('complete')) return '#22a861'
  if (t.includes('progress')) return '#2563eb'
  if (t.includes('stuck') || t.includes('blocked')) return '#D42020'
  if (t.includes('review')) return '#f59e0b'
  return '#9ca3af'
}

function StatusPill({ text }: { text: string }) {
  const color = statusColor(text)
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold text-white"
      style={{ background: color }}>
      {text || 'No Status'}
    </span>
  )
}

function extractStatus(item: any, columns: any[]) {
  const statusCol = columns.find(c => c.type === 'color')
  if (!statusCol) return ''
  return item.column_values.find((cv: any) => cv.id === statusCol.id)?.text ?? ''
}

function extractDate(item: any, columns: any[]) {
  const dateCol = columns.find(c => c.type === 'date')
  if (!dateCol) return null
  return item.column_values.find((cv: any) => cv.id === dateCol.id)?.text ?? null
}

function extractPerson(item: any, columns: any[]) {
  const personCol = columns.find(c => c.type === 'multiple-person' || c.type === 'person')
  if (!personCol) return null
  return item.column_values.find((cv: any) => cv.id === personCol.id)?.text ?? null
}

export function MondayProjectsClient({
  profile,
  boards,
  initialBoard,
}: {
  profile: any
  boards: any[]
  initialBoard: any
}) {
  const [board, setBoard] = useState<any>(initialBoard)
  const [loadingBoard, setLoadingBoard] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [groupFilter, setGroupFilter] = useState('All')

  const isAdmin = profile.role === 'superadmin' || profile.role === 'pm'

  const loadBoard = async (boardId: string) => {
    setLoadingBoard(true)
    setSelectedId(null)
    setGroupFilter('All')
    const res = await fetch(`/api/monday/boards?boardId=${boardId}`)
    const json = await res.json()
    setBoard(json.items ?? null)
    setLoadingBoard(false)
  }

  const columns: any[] = board?.columns ?? []
  const items: any[] = board?.items_page?.items ?? []
  const groups: string[] = ['All', ...Array.from(new Set(items.map((i: any) => i.group?.title).filter(Boolean)))]

  const filtered = groupFilter === 'All' ? items : items.filter(i => i.group?.title === groupFilter)
  const selectedItem = selectedId ? items.find(i => i.id === selectedId) : null

  return (
    <div className="flex h-full overflow-hidden">
      {/* List */}
      <div className={`${selectedId ? 'w-[420px]' : 'w-full'} flex-shrink-0 p-7 overflow-y-auto border-r border-[#e8e6e3] transition-all`}>
        <div className="mb-5">
          <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>
            Monday.com
          </div>
          <h1 className="text-2xl font-extrabold">
            {board ? board.name : 'Projects'}
          </h1>
        </div>

        {/* Board picker for admin/PM */}
        {isAdmin && boards.length > 0 && (
          <select
            className="mb-5 w-full px-3 py-2 border-[1.5px] border-[#e8e6e3] rounded-lg text-[13px] outline-none focus:border-[#D42020] bg-white"
            defaultValue=""
            onChange={e => e.target.value && loadBoard(e.target.value)}
          >
            <option value="" disabled>Select a board…</option>
            {boards.map((b: any) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        )}

        {/* Group filter tabs */}
        {board && groups.length > 1 && (
          <div className="flex gap-2 mb-5 flex-wrap">
            {groups.map(g => (
              <button key={g} onClick={() => setGroupFilter(g)}
                className={`px-3.5 py-1.5 rounded-full border-[1.5px] text-[12.5px] font-semibold cursor-pointer transition-colors ${
                  groupFilter === g ? 'text-white border-[#D42020]' : 'border-[#e8e6e3] text-gray-500 hover:border-gray-300 bg-white'
                }`}
                style={groupFilter === g ? { background: '#D42020' } : {}}>
                {g}
              </button>
            ))}
          </div>
        )}

        {loadingBoard && (
          <div className="text-[13px] text-gray-400 py-10 text-center">Loading board…</div>
        )}

        {!board && !loadingBoard && isAdmin && (
          <div className="text-[13px] text-gray-400 py-10 text-center">Select a board above to view projects.</div>
        )}

        <div className="flex flex-col gap-2.5">
          {filtered.map(item => {
            const status = extractStatus(item, columns)
            const dueDate = extractDate(item, columns)
            const person = extractPerson(item, columns)
            const subtaskCount = item.subitems?.length ?? 0
            const doneTasks = item.subitems?.filter((s: any) => {
              const sc = extractStatus(s, columns)
              return sc.toLowerCase().includes('done') || sc.toLowerCase().includes('complete')
            }).length ?? 0

            return (
              <Card key={item.id}
                onClick={() => setSelectedId(selectedId === item.id ? null : item.id)}
                className={selectedId === item.id ? '!border-[#D42020] !border-[1.5px] !bg-red-50/30' : ''}>
                <div className="flex items-start justify-between gap-2.5 mb-2">
                  <div className="flex-1 min-w-0">
                    <div className="text-[15px] font-bold mb-1.5 truncate">{item.name}</div>
                    <div className="flex gap-2 items-center flex-wrap">
                      <StatusPill text={status} />
                      {item.group?.title && (
                        <span className="text-xs text-gray-400">{item.group.title}</span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex justify-between mt-2 text-xs text-gray-400">
                  {subtaskCount > 0
                    ? <span>{doneTasks}/{subtaskCount} subtasks</span>
                    : <span />}
                  <div className="flex gap-3">
                    {person && <span>{person}</span>}
                    {dueDate && <span>Due {dueDate}</span>}
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      </div>

      {/* Detail panel */}
      {selectedItem && (
        <div className="flex-1 overflow-y-auto p-7">
          <div className="flex justify-between items-start mb-5">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[1.1px] mb-1" style={{ color: '#D42020' }}>
                {selectedItem.group?.title}
              </div>
              <h2 className="text-xl font-extrabold">{selectedItem.name}</h2>
            </div>
            <button onClick={() => setSelectedId(null)}
              className="text-gray-300 hover:text-gray-500 text-lg p-1 cursor-pointer">✕</button>
          </div>

          {/* Column values */}
          <Card className="mb-4">
            <div className="text-[11px] font-bold uppercase tracking-[0.8px] text-gray-400 mb-3">Details</div>
            <div className="flex flex-col gap-2">
              {selectedItem.column_values
                .filter((cv: any) => cv.text)
                .map((cv: any) => {
                  const col = columns.find(c => c.id === cv.id)
                  return (
                    <div key={cv.id} className="flex items-center gap-3">
                      <span className="text-[11.5px] text-gray-400 w-28 flex-shrink-0">{col?.title ?? cv.id}</span>
                      <span className="text-[13px] font-medium">{cv.text}</span>
                    </div>
                  )
                })}
            </div>
          </Card>

          {/* Subitems as tasks */}
          {(selectedItem.subitems?.length ?? 0) > 0 && (
            <Card>
              <div className="text-[11px] font-bold uppercase tracking-[0.8px] text-gray-400 mb-3.5">Subitems</div>
              {selectedItem.subitems.map((sub: any, i: number) => {
                const subStatus = extractStatus(sub, columns)
                const isDone = subStatus.toLowerCase().includes('done') || subStatus.toLowerCase().includes('complete')
                return (
                  <div key={sub.id}
                    className={`pb-3.5 mb-3.5 ${i < selectedItem.subitems.length - 1 ? 'border-b border-[#e8e6e3]' : ''}`}>
                    <div className="flex items-center gap-2.5">
                      <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0`}
                        style={{ background: statusColor(subStatus) }}>
                        {isDone && <span className="text-white text-[10px]">✓</span>}
                      </div>
                      <span className={`flex-1 text-[13.5px] font-semibold ${isDone ? 'line-through text-gray-400' : ''}`}>
                        {sub.name}
                      </span>
                      {subStatus && <StatusPill text={subStatus} />}
                    </div>
                  </div>
                )
              })}
            </Card>
          )}
        </div>
      )}
    </div>
  )
}
