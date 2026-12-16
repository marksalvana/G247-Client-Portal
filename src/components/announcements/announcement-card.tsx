// One announcement as employees see it on their dashboard (also used for the
// live preview in HR's editor). No client hooks of its own.
import { Card } from '@/components/ui/card'
import { Markdown } from '@/components/lms/markdown'
import { When } from '@/components/ui/when'
import type { Announcement } from '@/types'

export function AnnouncementCard({ a }: { a: Pick<Announcement, 'title' | 'body' | 'important' | 'author_name' | 'starts_at'> }) {
  return (
    <Card className="!p-0 overflow-hidden" data-testid="announcement">
      <div className="flex">
        <div className="w-1.5 flex-shrink-0" style={{ background: a.important ? '#D42020' : '#2563eb' }} aria-hidden />
        <div className="px-5 py-4 min-w-0 flex-1">
          <div className="flex items-start gap-2 flex-wrap mb-1.5">
            {a.important && <span className="text-[10.5px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full mt-0.5" style={{ background: '#fee2e2', color: '#b91c1c' }}>Important</span>}
            <h3 className="text-[16px] font-extrabold leading-snug break-words" data-testid="announcement-title">{a.title}</h3>
          </div>
          <div className="text-[13.5px] text-gray-700 leading-relaxed flex flex-col gap-2 break-words" data-testid="announcement-body">
            <Markdown source={a.body} />
          </div>
          <div className="text-[11.5px] text-gray-400 mt-3">Posted by {a.author_name} · <When iso={a.starts_at} dateOnly /></div>
        </div>
      </div>
    </Card>
  )
}
