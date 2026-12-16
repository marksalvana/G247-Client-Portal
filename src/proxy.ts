import { createServerClient } from '@supabase/ssr'
import { isPortalKind, loginPath, portalHome } from '@/lib/portal'
import { NextResponse, type NextRequest } from 'next/server'

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  const { pathname, search } = request.nextUrl
  const isAuthRoute = pathname === '/login' || pathname.startsWith('/login/')
  const isEmployeeRoute = pathname === '/employee' || pathname.startsWith('/employee/')
  const isClientRoute = ['/dashboard', '/projects', '/quotes', '/approvals', '/sites', '/requests', '/admin']
    .some(p => pathname === p || pathname.startsWith(p + '/'))

  // Not signed in → that portal's own sign-in page, remembering where they were going.
  if (!user && (isEmployeeRoute || isClientRoute)) {
    return NextResponse.redirect(new URL(loginPath(isEmployeeRoute ? 'employee' : 'client', { next: pathname + search }), request.url))
  }

  // Already signed in → skip the sign-in page for the chosen portal.
  if (user && isAuthRoute) {
    const portal = pathname.split('/')[2] ?? request.nextUrl.searchParams.get('portal')
    if (isPortalKind(portal)) return NextResponse.redirect(new URL(portalHome(portal), request.url))
  }

  // `/` is the public landing page (portal picker) — no redirect.

  return supabaseResponse
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
