import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { fetchQuotes } from '@/lib/monday/quotes'
import { QuotesClient } from './quotes-client'
import { QuotesSkeleton } from './quotes-skeleton'

export const dynamic = 'force-dynamic'

export default async function QuotesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login/client')

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, name, email, role')
    .eq('id', user.id)
    .single()
  if (!profile) redirect('/login/client')

  // Clients only see quotes addressed to their email; staff see everything.
  const isStaff = profile.role === 'pm' || profile.role === 'superadmin'
  const filterEmail = isStaff ? null : (profile.email ?? user.email ?? '')

  // The shell renders immediately; quotes stream in via Suspense once the
  // Monday fetch resolves (or arrive instantly on a cache hit).
  return (
    <div className="p-4 md:p-9 overflow-y-auto h-full">
      <div className="mb-6">
        <div className="text-[11px] font-bold uppercase tracking-[1.2px] mb-1" style={{ color: '#D42020' }}>
          {isStaff ? 'All client quotes' : 'Your quotes'}
        </div>
        <h1 className="text-xl md:text-2xl font-extrabold">Quotes &amp; Estimates</h1>
        <p className="text-[13px] text-gray-400 mt-1">
          {isStaff
            ? 'Approve, reject, and track every quote across all clients.'
            : 'Approve or reject quotes addressed to your email.'}
        </p>
      </div>

      <Suspense fallback={<QuotesSkeleton />}>
        <QuotesList profile={profile} filterEmail={filterEmail} />
      </Suspense>
    </div>
  )
}

async function QuotesList({ profile, filterEmail }: { profile: any; filterEmail: string | null }) {
  let quotes: any[] = []
  let error: string | null = null
  try {
    quotes = await fetchQuotes(filterEmail)
  } catch (e: any) {
    error = e?.message ?? 'Failed to load quotes from Monday'
  }
  return <QuotesClient profile={profile} quotes={quotes} error={error} />
}
