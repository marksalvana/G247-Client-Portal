// Loading a person's plan for the My Initiatives / Review Initiatives pages.
// Uses the signed-in user's client, so RLS (owner or subscriber) applies.
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { addWeeks, companyToday, monthBefore } from '@/lib/initiatives/shared'
import type { Initiative, InitiativeFeedback } from '@/types'

export type Plan = { initiatives: Initiative[]; feedback: InitiativeFeedback[]; completed: Initiative[]; completedSince: string }

// The owner's initiatives and feedback for `week` and the week after, and the
// log of initiatives they completed in the last month (newest first).
export async function loadPlan(supabase: SupabaseClient, ownerId: string, week: string): Promise<Plan> {
  const weeks = [week, addWeeks(week, 1)]
  const since = monthBefore(companyToday())
  const [{ data: initiatives }, { data: feedback }, { data: completed }] = await Promise.all([
    supabase.from('initiatives').select('*').eq('owner_id', ownerId).in('week_start', weeks).order('created_at'),
    supabase.from('initiative_feedback').select('*').eq('owner_id', ownerId).in('week_start', weeks).order('created_at'),
    supabase.from('initiatives').select('*').eq('owner_id', ownerId).eq('status', 'done').gte('done_at', `${since}T00:00:00`)
      .order('done_at', { ascending: false }).limit(300),
  ])
  return {
    initiatives: (initiatives ?? []) as Initiative[], feedback: (feedback ?? []) as InitiativeFeedback[],
    completed: (completed ?? []) as Initiative[], completedSince: since,
  }
}
