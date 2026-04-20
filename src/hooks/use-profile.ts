'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Profile, Company } from '@/types'

export function useProfile() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [company, setCompany] = useState<Company | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const supabase = createClient()

    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setLoading(false); return }

      const { data: p } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single()

      if (!p) { setLoading(false); return }
      setProfile(p)

      if (p.company_id) {
        const { data: c } = await supabase
          .from('companies')
          .select('*, sites(*)')
          .eq('id', p.company_id)
          .single()
        setCompany(c)
      }

      setLoading(false)
    }

    load()
  }, [])

  return { profile, company, loading }
}
