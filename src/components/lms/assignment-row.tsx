import Link from 'next/link'
import { ProgressBar } from '@/components/ui/progress-bar'
import { StatusPill } from '@/components/lms/status-pill'
import { displayStatus, dueLabel, isOverdue, minutesLabel } from '@/lib/lms/shared'
import type { Course, CourseAssignment } from '@/types'

export function AssignmentRow({ assignment: a, course: c }: { assignment: CourseAssignment; course: Course }) {
  const status = displayStatus(a)
  const cta = a.status === 'completed' ? 'Review' : a.status === 'in_progress' ? 'Continue' : 'Start'
  return (
    <Link href={`/employee/trainings/${c.id}`} data-testid="assignment-row"
      className="flex flex-col md:flex-row md:items-center gap-3 md:gap-5 py-4 border-b border-[#e8e6e3] last:border-0 no-underline text-inherit group">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[14.5px] font-bold group-hover:text-[#D42020] transition-colors">{c.title}</span>
          {c.required_for_onboarding && (
            <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-px rounded" style={{ background: 'rgba(212,32,32,0.08)', color: '#D42020' }}>Required</span>
          )}
        </div>
        <div className="text-[12px] text-gray-400 mt-0.5">{c.category} · {minutesLabel(c.estimated_minutes)}</div>
      </div>
      <div className="w-full md:w-44">
        <div className="flex justify-between text-[11px] text-gray-400 mb-1"><span>Progress</span><span className="font-semibold text-gray-600">{a.progress_percent}%</span></div>
        <ProgressBar value={a.progress_percent} height={5} />
      </div>
      <div className="md:w-36 text-[12px] font-semibold" style={{ color: isOverdue(a) ? '#b91c1c' : '#6b7280' }}>{dueLabel(a)}</div>
      <div className="flex items-center gap-3 md:w-48 md:justify-end">
        <StatusPill status={status} />
        <span className="text-[12.5px] font-bold px-3 py-1.5 rounded-lg text-white" style={{ background: a.status === 'completed' ? '#6b7280' : '#D42020' }}>{cta} →</span>
      </div>
    </Link>
  )
}
