'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export function LoginForm() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    const supabase = createClient()
    const { error } = await supabase.auth.signInWithPassword({ email, password })

    if (error) {
      setError(error.message)
      setLoading(false)
      return
    }

    router.push('/dashboard')
    router.refresh()
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div>
        <label className="text-[11.5px] font-bold uppercase tracking-[0.8px] block mb-1.5" style={{ color: 'rgba(255,255,255,0.5)' }}>
          Email
        </label>
        <input
          type="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          placeholder="you@company.com"
          required
          className="w-full px-3 py-2.5 rounded-lg text-[13.5px] text-white outline-none border-[1.5px] border-white/10 focus:border-[#D42020] transition-colors"
          style={{ background: 'rgba(255,255,255,0.07)' }}
        />
      </div>

      <div>
        <label className="text-[11.5px] font-bold uppercase tracking-[0.8px] block mb-1.5" style={{ color: 'rgba(255,255,255,0.5)' }}>
          Password
        </label>
        <input
          type="password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          placeholder="••••••••"
          required
          className="w-full px-3 py-2.5 rounded-lg text-[13.5px] text-white outline-none border-[1.5px] border-white/10 focus:border-[#D42020] transition-colors"
          style={{ background: 'rgba(255,255,255,0.07)' }}
        />
      </div>

      {error && (
        <div className="text-[13px] text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        className="mt-1 w-full py-3 rounded-lg font-bold text-[15px] text-white transition-opacity disabled:opacity-60 cursor-pointer"
        style={{ background: '#D42020' }}
      >
        {loading ? 'Signing in…' : 'Sign in →'}
      </button>
    </form>
  )
}
