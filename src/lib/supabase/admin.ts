import 'server-only'
import { createClient } from '@supabase/supabase-js'

// Service-role client (bypasses RLS). Server-only: use it after the caller has
// been authenticated/authorised, for writes users must not make directly
// (e.g. training progress, role changes on access approval).
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}
