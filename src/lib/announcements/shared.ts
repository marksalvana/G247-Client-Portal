// Announcements: helpers shared by server and client.
import type { Announcement } from '@/types'

export const ANNOUNCEMENT_LIMITS = { titleMax: 120, bodyMax: 5000 } as const

export type AnnouncementState = 'active' | 'scheduled' | 'ended'

// Active while starts_at <= now and (no end, or the end is still ahead) —
// the same rule as the RLS policy in migration 022.
export function announcementState(a: Pick<Announcement, 'starts_at' | 'ends_at'>, now = Date.now()): AnnouncementState {
  if (Date.parse(a.starts_at) > now) return 'scheduled'
  if (a.ends_at && Date.parse(a.ends_at) <= now) return 'ended'
  return 'active'
}

export const ANNOUNCEMENT_STATE_STYLES: Record<AnnouncementState, { label: string; bg: string; fg: string }> = {
  active:    { label: 'Active',    bg: '#dcfce7', fg: '#15803d' },
  scheduled: { label: 'Scheduled', bg: '#dbeafe', fg: '#1d4ed8' },
  ended:     { label: 'Ended',     bg: '#f3f4f6', fg: '#6b7280' },
}

// Dashboard order: important first, then newest.
export const byDashboardOrder = (a: Announcement, b: Announcement) =>
  Number(b.important) - Number(a.important) || b.starts_at.localeCompare(a.starts_at)

// One-line plain-text preview of the Markdown body (for lists).
export const plainText = (md: string) => md
  .replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1')          // [label](url) → label
  .replace(/\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`/g, (_m, b, i, c) => b ?? i ?? c)
  .replace(/^\s*(#{1,3}\s+|[-*]\s+|\d+\.\s+|>\s?)/gm, '')  // headings, bullets, quotes
  .replace(/\s+/g, ' ')
  .trim()

// Dashboard section: collapsed (one line per announcement) by default. A
// person who clicks "Expand" gets a cookie so it stays expanded for them;
// collapsing again removes it.
export const ANNOUNCEMENTS_EXPANDED_COOKIE = 'g247_announcements_expanded'
export const startsExpanded = (cookieValue: string | undefined) => cookieValue === '1'

// Collapsed lines get a "New" tag for a few days after an announcement starts.
export const ANNOUNCEMENT_NEW_DAYS = 3
export const isNewAnnouncement = (a: Pick<Announcement, 'starts_at'>, now: number) =>
  now - Date.parse(a.starts_at) < ANNOUNCEMENT_NEW_DAYS * 86_400_000
