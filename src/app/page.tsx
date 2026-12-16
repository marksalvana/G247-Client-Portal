import Image from 'next/image'
import Link from 'next/link'

// Landing page: pick a portal, then sign in / sign up with Google.
const PORTALS = [
  {
    id: 'employee',
    eyebrow: 'For G247 team members',
    title: 'Employee Portal',
    description: 'Complete your onboarding, work through required trainings and keep track of your progress.',
    points: ['Onboarding checklist', 'Training courses & quizzes', 'Completion tracking'],
    icon: '◆',
  },
  {
    id: 'client',
    eyebrow: 'For our clients',
    title: 'Client Portal',
    description: 'Follow your projects, approve work and quotes, and request website changes.',
    points: ['Live project status', 'Approvals & quotes', 'New requests'],
    icon: '◈',
  },
] as const

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-5 py-12" style={{ background: '#141414' }}>
      <div className="mb-10 text-center">
        <div className="relative h-10 w-44 mx-auto mb-5">
          <Image src="/g247-logo.png" alt="Group 24/7" fill className="object-contain brightness-0 invert" priority />
        </div>
        <h1 className="text-[26px] md:text-[32px] font-extrabold text-white">Welcome to G247 Hub</h1>
        <p className="text-[14px] mt-1.5" style={{ color: 'rgba(255,255,255,0.45)' }}>
          Choose the portal you want to sign in to.
        </p>
      </div>

      <div className="w-full max-w-3xl grid grid-cols-1 md:grid-cols-2 gap-4">
        {PORTALS.map(p => (
          <Link
            key={p.id}
            href={`/login?portal=${p.id}`}
            data-testid={`portal-${p.id}`}
            className="group rounded-2xl p-7 border transition-all hover:-translate-y-0.5 no-underline"
            style={{ background: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.09)' }}
          >
            <div className="flex items-center justify-between mb-5">
              <span className="w-11 h-11 rounded-xl flex items-center justify-center text-xl text-white" style={{ background: '#D42020' }}>
                {p.icon}
              </span>
              <span className="text-[11px] font-bold uppercase tracking-[1.2px]" style={{ color: 'rgba(255,255,255,0.35)' }}>
                {p.eyebrow}
              </span>
            </div>
            <div className="text-[21px] font-extrabold text-white mb-2">{p.title}</div>
            <p className="text-[13.5px] leading-relaxed mb-5" style={{ color: 'rgba(255,255,255,0.55)' }}>{p.description}</p>
            <ul className="flex flex-col gap-1.5 mb-6">
              {p.points.map(pt => (
                <li key={pt} className="text-[12.5px] flex items-center gap-2" style={{ color: 'rgba(255,255,255,0.6)' }}>
                  <span style={{ color: '#D42020' }}>✓</span>{pt}
                </li>
              ))}
            </ul>
            <span className="inline-flex items-center gap-1.5 text-[14px] font-bold text-white group-hover:gap-2.5 transition-all">
              Continue to {p.title} <span aria-hidden>→</span>
            </span>
          </Link>
        ))}
      </div>

      <div className="text-[12px] mt-10" style={{ color: 'rgba(255,255,255,0.22)' }}>
        Sign in or create your account with Google
      </div>
    </div>
  )
}
