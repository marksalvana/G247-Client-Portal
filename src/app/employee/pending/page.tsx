import Image from 'next/image'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { resolveEmployeeAccess } from '@/lib/lms/server'
import { fmtShort } from '@/lib/lms/shared'
import { RequestAccessButton, SignOutButton } from './pending-actions'

export const dynamic = 'force-dynamic'

export default async function EmployeePendingPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login?portal=employee')

  const access = await resolveEmployeeAccess(user)
  if (access.state === 'granted') redirect('/employee')
  const { data: profile } = await supabase.from('profiles').select('name, email').eq('id', user.id).single()

  const content = {
    pending: {
      icon: '⏳', title: 'Your access request is being reviewed',
      body: `Thanks for signing up${profile?.name ? `, ${profile.name.split(' ')[0]}` : ''}! An administrator needs to approve your Employee Portal access. You'll be able to start your onboarding as soon as it's approved.`,
    },
    declined: { icon: '✕', title: 'Access request declined', body: 'Your request for Employee Portal access was declined. If you think this is a mistake, contact your manager or HR.' },
    client: { icon: '◈', title: 'This is a client account', body: `${user.email} is registered as a client${access.state === 'client' && access.companyName ? ` of ${access.companyName}` : ''}. The Employee Portal is for G247 team members — use the Client Portal instead.` },
    inactive: { icon: '⏻', title: 'Your employee account is deactivated', body: 'Your access to the Employee Portal has ended. If you think this is a mistake, contact HR.' },
    none: { icon: '◆', title: 'Request Employee Portal access', body: `You're signed in as ${user.email}, which doesn't have Employee Portal access yet. New team members: request access and an administrator will approve it.` },
  }[access.state]

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 py-12" style={{ background: '#141414' }}>
      <div className="relative h-10 w-44 mx-auto mb-8">
        <Image src="/g247-logo.png" alt="Group 24/7" fill className="object-contain brightness-0 invert" />
      </div>
      <div className="w-full max-w-md rounded-2xl p-8 border text-center" style={{ background: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.08)' }} data-testid={`access-${access.state}`}>
        <div className="w-14 h-14 rounded-full mx-auto mb-4 flex items-center justify-center text-2xl text-white" style={{ background: access.state === 'declined' || access.state === 'inactive' ? '#6b7280' : '#D42020' }}>{content.icon}</div>
        <h1 className="text-xl font-extrabold text-white mb-2">{content.title}</h1>
        <p className="text-[13.5px] leading-relaxed mb-5" style={{ color: 'rgba(255,255,255,0.55)' }}>{content.body}</p>
        {access.state === 'pending' && (
          <div className="text-[12px] mb-5" style={{ color: 'rgba(255,255,255,0.35)' }}>Requested {fmtShort(access.requestedAt)} · {user.email}</div>
        )}
        <div className="flex flex-col gap-2.5">
          {access.state === 'none' && <RequestAccessButton />}
          {access.state === 'client' && (
            <Link href="/dashboard" className="w-full py-3 rounded-lg font-bold text-[14px] text-white no-underline" style={{ background: '#D42020' }}>Go to the Client Portal →</Link>
          )}
          <SignOutButton />
        </div>
      </div>
    </div>
  )
}
