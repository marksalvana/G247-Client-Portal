import { LoginForm } from './login-form'
import Image from 'next/image'

export default function LoginPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 py-12" style={{ background: '#141414' }}>
      <div className="mb-10 text-center">
        <div className="relative h-10 w-44 mx-auto mb-4">
          <Image src="/g247-logo.png" alt="Group 24/7" fill className="object-contain brightness-0 invert" />
        </div>
        <div className="text-[13px] font-semibold uppercase tracking-[1.5px]" style={{ color: 'rgba(255,255,255,0.4)' }}>
          Client Portal
        </div>
      </div>

      <div className="w-full max-w-md rounded-2xl p-8 border" style={{ background: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.08)' }}>
        <h1 className="text-xl font-extrabold text-white mb-1.5">Sign in</h1>
        <p className="text-[13px] mb-6" style={{ color: 'rgba(255,255,255,0.4)' }}>
          Enter your email and password to access the portal.
        </p>
        <LoginForm />
      </div>

      <div className="text-[12px] mt-6" style={{ color: 'rgba(255,255,255,0.2)' }}>
        © 2026 Group 24/7 Worldwide
      </div>
    </div>
  )
}
