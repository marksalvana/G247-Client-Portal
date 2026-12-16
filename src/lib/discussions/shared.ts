// Discussion board: labels and helpers shared by server and client.
import type { DiscussionCategory } from '@/types'

export const DISCUSSION_CATEGORIES: { id: DiscussionCategory; label: string; color: string }[] = [
  { id: 'general',   label: 'General',               color: '#4b5563' },
  { id: 'ideas',     label: 'Ideas & suggestions',   color: '#7c3aed' },
  { id: 'questions', label: 'Questions & help',      color: '#2563eb' },
  { id: 'work',      label: 'Work & projects',       color: '#c2410c' },
  { id: 'social',    label: 'Social',                color: '#15803d' },
]
export const DISCUSSION_CATEGORY_IDS = DISCUSSION_CATEGORIES.map(c => c.id)
export const categoryInfo = (id: string) => DISCUSSION_CATEGORIES.find(c => c.id === id) ?? DISCUSSION_CATEGORIES[0]

export const DISCUSSION_SORTS = [
  { id: 'active', label: 'Active' },   // latest activity (new topic or comment)
  { id: 'top',    label: 'Top' },      // highest score
  { id: 'new',    label: 'New' },      // newest topics
] as const
export type DiscussionSort = typeof DISCUSSION_SORTS[number]['id']

export const DISCUSSION_LIMITS = {
  titleMin: 3, titleMax: 150, bodyMax: 10000, commentMax: 5000,
  topicsPerDay: 10, commentsPerDay: 100,
} as const

export const FORMER_EMPLOYEE = 'Former employee'

// "5m ago", "3h ago", "2d ago", then a date.
export function fmtAgo(iso: string, now = Date.now()) {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000))
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`
  return new Date(iso).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })
}

// Keep a search term safe for a PostgREST or=() filter value.
export const cleanSearch = (q: string) => q.replace(/[,()*%\\"]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
