import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { resolveEmployeeAccess } from '@/lib/lms/server'
import { safeNext, portalHome, type PortalKind } from '@/lib/portal'

export const dynamic = 'force-dynamic'

// OAuth (Google) return URL: exchange the one-time code for a session, then
// send the user to the portal they chose on the landing page.
export async function GET(request: Request) {
  const url = new URL(request.url)
  const portal: PortalKind = url.searchParams.get('portal') === 'employee' ? 'employee' : 'client'
  const next = safeNext(url.searchParams.get('next'), portalHome(portal))
  const code = url.searchParams.get('code')

  const backToLogin = (message: string) => {
    const dest = new URL('/login', url.origin)
    dest.searchParams.set('portal', portal)
    dest.searchParams.set('error', message)
    return NextResponse.redirect(dest)
  }

  const providerError = url.searchParams.get('error_description') ?? url.searchParams.get('error')
  if (providerError) return backToLogin(providerError)
  if (!code) return backToLogin('Sign-in link is missing or expired. Please try again.')

  const supabase = await createClient()
  const { data, error } = await supabase.auth.exchangeCodeForSession(code)
  if (error || !data.user) return backToLogin(error?.message ?? 'Could not complete sign-in. Please try again.')

  if (portal === 'employee') {
    // Signing up through the Employee Portal: accept an invite if there is
    // one, otherwise file an access request for an admin to approve.
    const access = await resolveEmployeeAccess(data.user, { autoRequest: true })
    return NextResponse.redirect(new URL(access.state === 'granted' ? next : '/employee/pending', url.origin))
  }
  return NextResponse.redirect(new URL(next, url.origin))
}
