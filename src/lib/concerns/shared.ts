// Employee concerns: labels and helpers shared by server and client.
import type { ConcernCategory, ConcernStatus, EmployeeConcern } from '@/types'

export const CONCERN_CATEGORIES: { id: ConcernCategory; label: string; hint: string }[] = [
  { id: 'bullying',          label: 'Bullying or harassment',       hint: 'Repeated unreasonable behaviour, intimidation, humiliation or threats.' },
  { id: 'sexual_harassment', label: 'Sexual harassment',            hint: 'Unwelcome sexual advances, comments, requests or conduct.' },
  { id: 'discrimination',    label: 'Discrimination',               hint: 'Unfair treatment because of race, sex, age, disability, religion, pregnancy, sexuality or similar.' },
  { id: 'misconduct',        label: 'Misconduct or policy breach',  hint: 'Dishonesty, misuse of company or client data, or a breach of the Code of Conduct.' },
  { id: 'health_safety',     label: 'Health & safety',              hint: 'A hazard, injury, near miss or unsafe practice.' },
  { id: 'interpersonal',     label: 'Conflict with a colleague',    hint: 'An ongoing disagreement or working relationship you need help with.' },
  { id: 'wellbeing',         label: 'Workload or wellbeing',        hint: 'Workload, stress, or something affecting you or a colleague at work.' },
  { id: 'other',             label: 'Something else',               hint: 'Any other work-related concern.' },
]
export const CONCERN_CATEGORY_IDS = CONCERN_CATEGORIES.map(c => c.id)
export const categoryLabel = (id: string) => CONCERN_CATEGORIES.find(c => c.id === id)?.label ?? id

export const CONCERN_STATUS_STYLES: Record<ConcernStatus, { label: string; bg: string; fg: string }> = {
  new:       { label: 'New',       bg: '#fef3c7', fg: '#b45309' },
  in_review: { label: 'In review', bg: '#dbeafe', fg: '#1d4ed8' },
  resolved:  { label: 'Resolved',  bg: '#dcfce7', fg: '#15803d' },
  withdrawn: { label: 'Withdrawn', bg: '#f3f4f6', fg: '#6b7280' },
}

export const OPEN_CONCERN_STATUSES: ConcernStatus[] = ['new', 'in_review']
export const isOpenConcern = (c: Pick<EmployeeConcern, 'status'>) => OPEN_CONCERN_STATUSES.includes(c.status)

// Reference shown to employees and HR, e.g. C-0007.
export const concernRef = (refNo: number | string) => `C-${String(refNo).padStart(4, '0')}`

export const CONCERN_LIMITS = {
  descriptionMin: 20,
  descriptionMax: 5000,
  textMax: 1000,      // witnesses, messages, notes
  resolutionMax: 2000,
  nameMax: 120,
} as const
