// Which portal(s) a role can use. Staff (superadmin, pm) can use both.
import type { UserRole } from '@/types'

export type PortalKind = 'employee' | 'client'

export const EMPLOYEE_ROLES: UserRole[] = ['superadmin', 'pm', 'employee']

export const isEmployeeRole = (role?: string | null) => !!role && (EMPLOYEE_ROLES as string[]).includes(role)
export const isClientPortalRole = (role?: string | null) => !!role && role !== 'employee'
export const isStaffRole = (role?: string | null) => role === 'superadmin' || role === 'pm'

// Offboarded staff keep their role (for history) but lose access.
export const isInactive = (p?: { employee_status?: string | null } | null) => p?.employee_status === 'inactive'
export const isActiveEmployee = (p?: { role?: string | null; employee_status?: string | null } | null) =>
  !!p && isEmployeeRole(p.role) && !isInactive(p)

// HR: super admins, plus PMs / employees granted HR access (active only).
export const isHrProfile = (p?: { role?: string | null; is_hr?: boolean | null; employee_status?: string | null } | null) =>
  !!p && !isInactive(p) && (p.role === 'superadmin' || (!!p.is_hr && (p.role === 'pm' || p.role === 'employee')))

export const EMPLOYMENT_TYPE_LABELS: Record<string, string> = {
  full_time: 'Full-time', part_time: 'Part-time', casual: 'Casual', contractor: 'Contractor',
}

export const ROLE_LABELS: Record<string, string> = {
  superadmin:   'Super Admin',
  pm:           'Project Manager',
  client_admin: 'Client Admin',
  client_user:  'Client User',
  employee:     'Employee',
}

// Only allow same-site relative redirects (prevents open redirects via ?next=).
export function safeNext(next: string | null | undefined, fallback: string) {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback
  return next
}

export const portalHome = (portal: PortalKind) => (portal === 'employee' ? '/employee' : '/dashboard')

export const isPortalKind = (v: unknown): v is PortalKind => v === 'employee' || v === 'client'

// Each portal has its own sign-in page: /login/employee and /login/client.
export function loginPath(portal: PortalKind, params: { next?: string | null; error?: string | null } = {}) {
  const qs = new URLSearchParams()
  if (params.next) qs.set('next', params.next)
  if (params.error) qs.set('error', params.error)
  const s = qs.toString()
  return `/login/${portal}${s ? `?${s}` : ''}`
}
