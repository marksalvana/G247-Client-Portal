import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { LoginForm } from './login-form'
import { safeNext, portalHome, isPortalKind, loginPath, type PortalKind } from '@/lib/portal'

const COPY: Record<PortalKind, { label: string; eyebrow: string; icon: string; title: string; sub: string }> = {
  employee: {
    label: 'Employee Portal',
    eyebrow: 'For G247 team members',
    icon: '◆',
    title: 'Employee sign-in',
    sub: 'Trainings, company policies, leave, reviews and initiatives.',
  },
  client: {
    label: 'Client Portal',
    eyebrow: 'For our clients',
    icon: '◈',
    title: 'Client sign-in',
    sub: 'Project status, approvals, quotes and new requests.',
  },
}

export async function generateMetadata({ params }: { params: Promise<{ portal: string }> }): Promise<Metadata> {
  const { portal } = await params
  return { title: isPortalKind(portal) ? `${COPY[portal].title} · G247 Hub` : 'G247 Hub' }
}

export default async function PortalLoginPage({ params, searchParams }: {
  params: Promise<{ portal: string }>
  searchParams: Promise<{ next?: string; error?: string }>
}) {
  const [{ portal }, sp] = await Promise.all([params, searchParams])
  if (!isPortalKind(portal)) notFound()
  const next = safeNext(sp.next, portalHome(portal))
  const copy = COPY[portal]
  const other: PortalKind = portal === 'employee' ? 'client' : 'employee'

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 py-12" style={{ background: '#141414' }}>
      <Link href="/" className="relative h-10 w-44 mb-8 block" aria-label="Back to portal selection">
        <Image src="/g247-logo.png" alt="Group 24/7" fill className="object-contain brightness-0 invert" />
      </Link>

      <div className="w-full max-w-md rounded-2xl p-8 border" style={{ background: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.08)' }}>
        <div className="flex items-center gap-3 mb-5">
          <span className="w-10 h-10 rounded-xl flex items-center justify-center text-lg text-white shrink-0" style={{ background: '#D42020' }} aria-hidden>
            {copy.icon}
          </span>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[1.2px]" style={{ color: 'rgba(255,255,255,0.4)' }}>
              G247 Hub · {copy.label}
            </div>
            <div className="text-[12px]" style={{ color: 'rgba(255,255,255,0.35)' }}>{copy.eyebrow}</div>
          </div>
        </div>
        <h1 className="text-[22px] font-extrabold text-white mb-1">{copy.title}</h1>
        <p className="text-[13px] mb-6" style={{ color: 'rgba(255,255,255,0.45)' }}>{copy.sub}</p>
        <LoginForm portal={portal} next={next} initialError={sp.error ?? null} />
      </div>

      <div className="flex items-center gap-4 text-[12.5px] mt-6">
        <Link href="/" className="hover:text-white transition-colors" style={{ color: 'rgba(255,255,255,0.4)' }}>← Choose a different portal</Link>
        <span style={{ color: 'rgba(255,255,255,0.15)' }}>·</span>
        <Link href={loginPath(other)} className="hover:text-white transition-colors" style={{ color: 'rgba(255,255,255,0.4)' }}>
          {COPY[other].label} sign-in
        </Link>
      </div>
    </div>
  )
}
