'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import type { PortalKind } from '@/lib/portal'

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>
    </svg>
  )
}

// Friendlier wording for auth errors shown on this page.
function friendly(message: string | null) {
  if (!message) return ''
  if (/banned/i.test(message)) return 'Your account has been deactivated. Contact HR if you think this is a mistake.'
  return message
}

export function LoginForm({ portal, next, initialError }: { portal: PortalKind; next: string; initialError: string | null }) {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(friendly(initialError))
  const [loading, setLoading] = useState<'google' | 'password' | null>(null)
  const [showPassword, setShowPassword] = useState(false)

  const handleGoogle = async () => {
    setError('')
    setLoading('google')
    const supabase = createClient()
    const redirectTo = new URL('/auth/callback', window.location.origin)
    redirectTo.searchParams.set('portal', portal)
    redirectTo.searchParams.set('next', next)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: redirectTo.toString(), queryParams: { prompt: 'select_account' } },
    })
    if (error) { setError(error.message); setLoading(null) }
    // on success the browser is redirected to Google
  }

  const handlePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading('password')
    const supabase = createClient()
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      setError(friendly(error.message))
      setLoading(null)
      return
    }
    router.push(next)
    router.refresh()
  }

  const inputClass = 'w-full px-3 py-2.5 rounded-lg text-[13.5px] text-white outline-none border-[1.5px] border-white/10 focus:border-[#D42020] transition-colors'
  const labelClass = 'text-[11.5px] font-bold uppercase tracking-[0.8px] block mb-1.5'

  return (
    <div className="flex flex-col gap-4">
      <button
        type="button"
        onClick={handleGoogle}
        disabled={loading !== null}
        className="w-full py-3 rounded-lg font-bold text-[15px] flex items-center justify-center gap-3 bg-white text-[#1f1f1f] hover:bg-gray-100 transition-colors disabled:opacity-60 cursor-pointer"
      >
        <GoogleIcon />
        {loading === 'google' ? 'Redirecting to Google…' : 'Continue with Google'}
      </button>
      <p className="text-[11.5px] text-center -mt-1" style={{ color: 'rgba(255,255,255,0.35)' }}>
        Signs you in — or creates your account on first use.
      </p>

      {error && (
        <div role="alert" className="text-[13px] text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
          {error}
        </div>
      )}

      <div className="flex items-center gap-3 my-1">
        <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.08)' }} />
        <button
          type="button"
          onClick={() => setShowPassword(v => !v)}
          className="text-[12px] font-semibold cursor-pointer hover:text-white transition-colors"
          style={{ color: 'rgba(255,255,255,0.4)' }}
        >
          {showPassword ? 'Hide email sign-in' : 'Sign in with email & password instead'}
        </button>
        <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.08)' }} />
      </div>

      {showPassword && (
        <form onSubmit={handlePassword} className="flex flex-col gap-4">
          <div>
            <label className={labelClass} style={{ color: 'rgba(255,255,255,0.5)' }}>Email</label>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" required
              className={inputClass} style={{ background: 'rgba(255,255,255,0.07)' }} />
          </div>
          <div>
            <label className={labelClass} style={{ color: 'rgba(255,255,255,0.5)' }}>Password</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" required
              className={inputClass} style={{ background: 'rgba(255,255,255,0.07)' }} />
          </div>
          <button type="submit" disabled={loading !== null}
            className="w-full py-3 rounded-lg font-bold text-[15px] text-white transition-opacity disabled:opacity-60 cursor-pointer"
            style={{ background: '#D42020' }}>
            {loading === 'password' ? 'Signing in…' : 'Sign in →'}
          </button>
        </form>
      )}
    </div>
  )
}
