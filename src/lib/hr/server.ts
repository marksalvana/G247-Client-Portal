// Employee-records (HR) rules. Server-only; used by /api/hr/* routes.
import 'server-only'
import { jsonError } from '@/lib/lms/server'
import { isISODate } from '@/lib/leave/shared'
import { isCountryCode } from '@/lib/countries'
import type { Profile } from '@/types'

export const STAFF_ROLES = ['employee', 'pm', 'superadmin'] as const
export const EMPLOYMENT_TYPES = ['full_time', 'part_time', 'casual', 'contractor'] as const

// Which roles the acting user may assign. Only superadmins can create or
// promote to superadmin.
export const assignableRoles = (actor: Profile) =>
  actor.role === 'superadmin' ? [...STAFF_ROLES] : ['employee', 'pm']

// Can `actor` manage `target`'s record? HR can't touch superadmins.
export function manageError(actor: Profile, target: Pick<Profile, 'id' | 'role'> | null) {
  if (!target || !STAFF_ROLES.includes(target.role as typeof STAFF_ROLES[number])) return jsonError(404, 'Employee not found')
  if (target.role === 'superadmin' && actor.role !== 'superadmin') return jsonError(403, 'Only a super admin can change a super admin’s record.')
  return null
}

type Fields = Partial<Pick<Profile, 'name' | 'job_title' | 'department' | 'location' | 'phone' | 'employment_type' | 'manager_id' | 'start_date' | 'end_date' | 'role' | 'is_hr' | 'country_code'>>

// Validate the editable employee fields present in `body`.
// Returns { fields } or { error } (a Response).
export function parseEmployeeFields(body: Record<string, unknown>, actor: Profile, { requireName = false } = {}):
  { fields: Fields; error?: undefined } | { error: Response; fields?: undefined } {
  const f: Fields = {}
  const text = (key: 'name' | 'job_title' | 'department' | 'location', max: number) => {
    if (!(key in body)) return null
    const v = typeof body[key] === 'string' ? (body[key] as string).trim() : ''
    if (v.length > max) return `${key.replace('_', ' ')} is too long (max ${max} characters)`
    if (key === 'name') { if (!v) return 'Name is required'; f.name = v } else f[key] = v || null
    return null
  }
  const err = text('name', 100) ?? text('job_title', 100) ?? text('department', 100) ?? text('location', 100)
  if (err) return { error: jsonError(400, err) }
  if (requireName && !f.name) return { error: jsonError(400, 'Name is required') }

  if ('phone' in body) {
    const v = typeof body.phone === 'string' ? body.phone.trim() : ''
    if (v && !/^[0-9+()\s.-]{6,30}$/.test(v)) return { error: jsonError(400, 'Enter a valid phone number') }
    f.phone = v || null
  }
  if ('country_code' in body) {
    const v = typeof body.country_code === 'string' ? body.country_code.trim().toUpperCase() : body.country_code
    if (v === null || v === '') f.country_code = null
    else if (isCountryCode(v)) f.country_code = v
    else return { error: jsonError(400, 'Choose a valid country') }
  }
  if ('employment_type' in body) {
    if (!EMPLOYMENT_TYPES.includes(body.employment_type as typeof EMPLOYMENT_TYPES[number])) return { error: jsonError(400, 'Invalid employment type') }
    f.employment_type = body.employment_type as Fields['employment_type']
  }
  for (const key of ['start_date', 'end_date'] as const) {
    if (!(key in body)) continue
    const v = body[key]
    if (v === null || v === '') f[key] = null
    else if (isISODate(v)) f[key] = v
    else return { error: jsonError(400, `Invalid ${key.replace('_', ' ')}`) }
  }
  if ('manager_id' in body) {
    const v = body.manager_id
    if (v === null || v === '') f.manager_id = null
    else if (typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v)) f.manager_id = v
    else return { error: jsonError(400, 'Invalid manager') }
  }
  if ('role' in body) {
    if (!assignableRoles(actor).includes(body.role as string)) {
      return { error: jsonError(body.role === 'superadmin' ? 403 : 400, body.role === 'superadmin' ? 'Only a super admin can assign the Super Admin role.' : 'Invalid role') }
    }
    f.role = body.role as Fields['role']
  }
  if ('is_hr' in body) f.is_hr = body.is_hr === true
  return { fields: f }
}

export const normalizeEmail = (v: unknown) => (typeof v === 'string' ? v.trim().toLowerCase() : '')
export const isEmail = (v: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)
