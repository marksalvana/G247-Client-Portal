// Small display pieces for the discussion board (no client hooks of their own).
import { Avatar } from '@/components/ui/avatar'
import { When } from '@/components/ui/when'
import { FORMER_EMPLOYEE, categoryInfo } from '@/lib/discussions/shared'
import type { DiscussionAuthor } from '@/types'

export function CategoryPill({ category }: { category: string }) {
  const c = categoryInfo(category)
  return <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap" style={{ background: c.color + '14', color: c.color }} data-testid="category-pill">
    <span className="w-1.5 h-1.5 rounded-full" style={{ background: c.color }} />{c.label}</span>
}

export function Tag({ children, tone }: { children: React.ReactNode; tone: 'pin' | 'lock' }) {
  const s = tone === 'pin' ? { background: '#fef3c7', color: '#92400e' } : { background: '#f3f4f6', color: '#4b5563' }
  return <span className="inline-flex px-1.5 py-px rounded-full text-[10.5px] font-bold whitespace-nowrap" style={s}>{children}</span>
}

export function AuthorLine({ author, at, edited, you, small }: { author?: DiscussionAuthor; at: string; edited?: string | null; you?: boolean; small?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 ${small ? 'text-[11.5px]' : 'text-[12px]'} text-gray-400 flex-wrap`}>
      <Avatar initials={author?.avatar_initials ?? '?'} size="sm" color={author ? '#1a1a1a' : '#c4c4c4'} className={small ? '!w-5 !h-5 !text-[8px]' : ''} />
      <b className="text-gray-700 font-semibold" data-testid="author-name">{author?.name ?? FORMER_EMPLOYEE}{you && <span className="font-normal text-gray-400"> (you)</span>}</b>
      {author?.job_title && !small && <span>{author.job_title}</span>}
      <span>·</span><When iso={at} ago />
      {edited && <span title="Edited">· edited</span>}
    </span>
  )
}
