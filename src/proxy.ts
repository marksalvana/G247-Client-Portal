import { createServerClient } from '@supabase/ssr'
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
  const isAuthRoute = pathname.startsWith('/login')
  const isEmployeeRoute = pathname === '/employee' || pathname.startsWith('/employee/')
  const isClientRoute = ['/dashboard', '/projects', '/quotes', '/approvals', '/sites', '/requests', '/admin']
    .some(p => pathname === p || pathname.startsWith(p + '/'))

  // Not signed in → portal-specific login, remembering where they were going.
  if (!user && (isEmployeeRoute || isClientRoute)) {
    const url = new URL('/login', request.url)
    url.searchParams.set('portal', isEmployeeRoute ? 'employee' : 'client')
    url.searchParams.set('next', pathname + search)
    return NextResponse.redirect(url)
  }

  // Already signed in → skip the login page for the chosen portal.
  if (user && isAuthRoute) {
    const portal = request.nextUrl.searchParams.get('portal')
    return NextResponse.redirect(new URL(portal === 'employee' ? '/employee' : '/dashboard', request.url))
  }

  // `/` is the public landing page (portal picker) — no redirect.

  return supabaseResponse
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
