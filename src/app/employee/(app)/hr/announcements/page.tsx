import { createClient } from '@/lib/supabase/server'
import { AnnouncementsClient } from './announcements-client'
import type { Announcement } from '@/types'

export const dynamic = 'force-dynamic'

// Every announcement (RLS: HR reads active, scheduled and ended ones), plus the
// request time so server and client group them identically.
async function loadAnnouncements() {
  const supabase = await createClient()
  const { data } = await supabase.from('announcements').select('*').order('starts_at', { ascending: false })
  return { announcements: (data ?? []) as Announcement[], now: Date.now() }
}

// HR Management → Announcements (the HR layout guards access).
export default async function AnnouncementsPage() {
  const { announcements, now } = await loadAnnouncements()
  return <AnnouncementsClient announcements={announcements} now={now} />
}
