import Image from 'next/image'
import Link from 'next/link'
import { LoginForm } from './login-form'
import { safeNext, portalHome, type PortalKind } from '@/lib/portal'

const COPY: Record<PortalKind, { label: string; title: string; sub: string }> = {
  employee: {
    label: 'Employee Portal',
    title: 'Sign in to the Employee Portal',
    sub: 'Use your Google account. New team members: signing in for the first time creates your account.',
  },
  client: {
    label: 'Client Portal',
    title: 'Sign in to the Client Portal',
    sub: 'Use your Google account. First time here? Continuing with Google creates your account.',
  },
}

export default async function LoginPage({ searchParams }: {
  searchParams: Promise<{ portal?: string; next?: string; error?: string }>
}) {
  const sp = await searchParams
  const portal: PortalKind = sp.portal === 'employee' ? 'employee' : 'client'
  const next = safeNext(sp.next, portalHome(portal))
  const copy = COPY[portal]
  const other: PortalKind = portal === 'employee' ? 'client' : 'employee'

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 py-12" style={{ background: '#141414' }}>
      <div className="mb-10 text-center">
        <Link href="/" className="relative h-10 w-44 mx-auto mb-4 block" aria-label="Back to portal selection">
          <Image src="/g247-logo.png" alt="Group 24/7" fill className="object-contain brightness-0 invert" />
        </Link>
        <div className="text-[13px] font-semibold uppercase tracking-[1.5px]" style={{ color: 'rgba(255,255,255,0.4)' }}>
          G247 Hub · {copy.label}
        </div>
      </div>

      <div className="w-full max-w-md rounded-2xl p-8 border" style={{ background: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.08)' }}>
        <h1 className="text-xl font-extrabold text-white mb-1.5">{copy.title}</h1>
        <p className="text-[13px] mb-6" style={{ color: 'rgba(255,255,255,0.45)' }}>{copy.sub}</p>
        <LoginForm portal={portal} next={next} initialError={sp.error ?? null} />
      </div>

      <div className="flex items-center gap-4 text-[12.5px] mt-6">
        <Link href="/" className="hover:text-white transition-colors" style={{ color: 'rgba(255,255,255,0.4)' }}>← All portals</Link>
        <span style={{ color: 'rgba(255,255,255,0.15)' }}>·</span>
        <Link href={`/login?portal=${other}`} className="hover:text-white transition-colors" style={{ color: 'rgba(255,255,255,0.4)' }}>
          Go to the {COPY[other].label}
        </Link>
      </div>
    </div>
  )
}
