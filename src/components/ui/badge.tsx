import { cn } from '@/lib/utils'

const statusStyles: Record<string, string> = {
  'In Progress':       'bg-blue-100 text-blue-700',
  'In Review':         'bg-purple-100 text-purple-700',
  'Awaiting Feedback': 'bg-amber-100 text-amber-700',
  'Awaiting Approval': 'bg-red-50 text-red-600',
  'Completed':         'bg-green-100 text-green-700',
  'Done':              'bg-green-100 text-green-700',
  'Not Started':       'bg-gray-100 text-gray-500',
  'Pending Review':    'bg-amber-100 text-amber-700',
  'Under Review':      'bg-blue-100 text-blue-700',
  'Approved':          'bg-green-100 text-green-700',
  'Pending':           'bg-red-50 text-red-600',
  'Changes Requested': 'bg-amber-100 text-amber-700',
  'active':            'bg-green-100 text-green-700',
  'inactive':          'bg-gray-100 text-gray-500',
}

const priorityStyles: Record<string, string> = {
  High:   'text-red-600',
  Medium: 'text-amber-600',
  Low:    'text-green-600',
}

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={cn('inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap', statusStyles[status] ?? 'bg-gray-100 text-gray-500')}>
      {status}
    </span>
  )
}

export function PriorityTag({ priority }: { priority: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs font-semibold', priorityStyles[priority] ?? 'text-gray-500')}>
      <span className={cn('w-1.5 h-1.5 rounded-full inline-block', {
        'bg-red-600': priority === 'High',
        'bg-amber-600': priority === 'Medium',
        'bg-green-600': priority === 'Low',
      })} />
      {priority}
    </span>
  )
}
