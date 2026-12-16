import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/form'
import { AssignmentRow } from '@/components/lms/assignment-row'
import { myAssignments, sortForWork } from '@/lib/lms/queries'
import { minutesLabel } from '@/lib/lms/shared'

export const dynamic = 'force-dynamic'

const TABS = [
  { id: 'todo', label: 'To do' },
  { id: 'completed', label: 'Completed' },
  { id: 'catalog', label: 'Optional courses' },
] as const

export default async function TrainingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: rawTab } = await searchParams
  const tab = TABS.some(t => t.id === rawTab) ? rawTab! : 'todo'
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login?portal=employee')
  const { rows, courses } = await myAssignments(supabase, user.id)

  const assignedIds = new Set(rows.map(r => r.course.id))
  const todo = sortForWork(rows.filter(r => r.assignment.status !== 'completed'))
  const completed = rows.filter(r => r.assignment.status === 'completed')
  const catalog = courses.filter(c => !assignedIds.has(c.id))
  const counts: Record<string, number> = { todo: todo.length, completed: completed.length, catalog: catalog.length }

  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <div className="mb-5">
        <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>Onboarding</div>
        <h1 className="text-xl md:text-2xl font-extrabold">My Trainings</h1>
        <p className="text-[13px] text-gray-400 mt-1">Required onboarding trainings and optional courses.</p>
      </div>

      <div className="flex gap-2 mb-4 flex-wrap">
        {TABS.map(t => (
          <Link key={t.id} href={`/employee/trainings?tab=${t.id}`}
            className="px-4 py-1.5 rounded-full text-[13px] font-semibold border no-underline"
            style={tab === t.id ? { background: '#D42020', color: 'white', borderColor: '#D42020' } : { background: 'white', color: '#374151', borderColor: '#e8e6e3' }}>
            {t.label} <span className="opacity-70">{counts[t.id]}</span>
          </Link>
        ))}
      </div>

      <Card>
        {tab === 'todo' && (todo.length === 0
          ? <EmptyState icon="✓" message="Nothing to do" sub="All your assigned trainings are complete." />
          : todo.map(r => <AssignmentRow key={r.assignment.id} assignment={r.assignment} course={r.course} />))}
        {tab === 'completed' && (completed.length === 0
          ? <EmptyState icon="◆" message="No completed trainings yet" />
          : completed.map(r => <AssignmentRow key={r.assignment.id} assignment={r.assignment} course={r.course} />))}
        {tab === 'catalog' && (catalog.length === 0
          ? <EmptyState icon="▤" message="No optional courses available" sub="You're enrolled in every published course." />
          : catalog.map(c => (
            <Link key={c.id} href={`/employee/trainings/${c.id}`} className="flex items-center gap-4 py-4 border-b border-[#e8e6e3] last:border-0 no-underline text-inherit group">
              <div className="flex-1 min-w-0">
                <div className="text-[14.5px] font-bold group-hover:text-[#D42020]">{c.title}</div>
                <div className="text-[12.5px] text-gray-500 mt-0.5 line-clamp-2">{c.description}</div>
                <div className="text-[12px] text-gray-400 mt-1">{c.category} · {minutesLabel(c.estimated_minutes)}</div>
              </div>
              <span className="text-[12.5px] font-bold px-3 py-1.5 rounded-lg border border-[#e8e6e3]">View course →</span>
            </Link>
          )))}
      </Card>
    </div>
  )
}
