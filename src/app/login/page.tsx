import { redirect } from 'next/navigation'
import { isPortalKind, loginPath } from '@/lib/portal'

// Each portal has its own sign-in page. Old links (/login?portal=employee)
// still work; a bare /login goes back to the portal choice.
export default async function LoginRedirect({ searchParams }: {
  searchParams: Promise<{ portal?: string; next?: string; error?: string }>
}) {
  const sp = await searchParams
  redirect(isPortalKind(sp.portal) ? loginPath(sp.portal, { next: sp.next, error: sp.error }) : '/')
}
