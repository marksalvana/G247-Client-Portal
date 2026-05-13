// ─────────────────────────────────────────────────────────────────────────────
// Monday extractors / normalisers for "Client Board Template v3i".
// All projects + subitems flow through these helpers. We key off column
// titles rather than column types because the template has many same-typed
// columns (e.g. 12 status columns, 14 date columns) and "first of type" is
// not deterministic.
// ─────────────────────────────────────────────────────────────────────────────

export type MondayFile = { name: string; url: string; ext?: string }

// ── Generic column lookup ────────────────────────────────────────────────────

export function findColumnByTitle(columns: any[], title: string) {
  if (!Array.isArray(columns)) return null
  const exact = columns.find((c: any) => c.title === title)
  if (exact) return exact
  const lower = title.toLowerCase()
  return columns.find((c: any) => (c.title ?? '').toLowerCase() === lower) ?? null
}

export function findColumnByTitleContains(columns: any[], needle: string) {
  if (!Array.isArray(columns)) return null
  const n = needle.toLowerCase()
  return columns.find((c: any) => (c.title ?? '').toLowerCase().includes(n)) ?? null
}

export function getCellByTitle(item: any, columns: any[], title: string) {
  const col = findColumnByTitle(columns, title)
  if (!col) return null
  return item?.column_values?.find((cv: any) => cv.id === col.id) ?? null
}

export function getCellByColumnId(item: any, columnId: string) {
  return item?.column_values?.find((cv: any) => cv.id === columnId) ?? null
}

export function getTextByTitle(item: any, columns: any[], title: string): string | null {
  const cell = getCellByTitle(item, columns, title)
  return getResolvedCellText(cell)
}

// Reads cell text robustly across types:
//   - Mirror/Formula cells return literal `text: "Column value type is not
//     supported"` (or empty) — prefer `display_value` provided by the
//     MirrorValue / FormulaValue GraphQL fragments.
//   - "null" string from FormulaValue.display_value (when an upstream input
//     resolves to null) is treated as no value.
export function getResolvedCellText(cell: any): string | null {
  if (!cell) return null
  const display = (cell.display_value ?? '').toString().trim()
  if (display && display.toLowerCase() !== 'null') return display
  const text = (cell.text ?? '').toString().trim()
  if (!text) return null
  if (text === 'Column value type is not supported') return null
  return text
}

function cleanText(text: any): string | null {
  if (text === null || text === undefined) return null
  const trimmed = String(text).trim()
  return trimmed.length > 0 ? trimmed : null
}

export function parseFiles(cell: any): MondayFile[] {
  if (!cell?.value) return []
  try {
    const parsed = JSON.parse(cell.value)
    const assets: any[] = Array.isArray(parsed?.files) ? parsed.files : Array.isArray(parsed) ? parsed : []
    return assets
      .map((a: any) => ({
        name: a.name ?? a.file_name ?? a.title ?? '(file)',
        url:  a.public_url ?? a.url ?? a.link ?? '',
        ext:  a.file_extension,
      }))
      .filter((f: MondayFile) => !!f.url)
  } catch {
    return []
  }
}

export function parseNumber(text: string | null | undefined): number | null {
  if (text === null || text === undefined) return null
  const cleaned = String(text).replace(/,/g, '').trim()
  if (!cleaned) return null
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : null
}

export function parseDateOrNull(text: string | null | undefined): string | null {
  // Monday returns dates as "YYYY-MM-DD" already. Pass through untouched
  // (Postgres `date` column accepts that format), null otherwise.
  if (!text) return null
  const m = String(text).match(/(\d{4}-\d{2}-\d{2})/)
  return m ? m[1] : null
}

// ── Completed-checkbox detection (subitems) ──────────────────────────────────

// Matches Monday checkbox columns whose title contains "complete" / "done".
// On the v3i subitem board this targets `complete_checkbox` "Complete Task?".
export function extractCompletedCheckbox(item: any, columns: any[]): boolean {
  const col = columns.find((c: any) => {
    if (c.type !== 'checkbox') return false
    const t = (c.title ?? '').toLowerCase()
    return t.includes('complet') || t.includes('done')
  })
  if (!col) return false
  const cv = getCellByColumnId(item, col.id)
  if (!cv) return false
  if ((cv.text ?? '').trim().length > 0) return true
  try {
    const parsed = cv.value ? JSON.parse(cv.value) : null
    return parsed?.checked === 'true' || parsed?.checked === true
  } catch {
    return false
  }
}

// ── Subitem status (the "🚫 Status" column, NOT the "🚫 Role" column) ──────

// Title-match the task status column. The new template names it "🚫 Status"
// (with the prohibition emoji prefix). We accept either form, plus any other
// status-typed column whose title is exactly "Status".
export function extractSubitemStatus(item: any, columns: any[]): string {
  const candidates = ['🚫 Status', 'Status']
  for (const title of candidates) {
    const col = findColumnByTitle(columns, title)
    if (col) {
      const cell = getCellByColumnId(item, col.id)
      const text = cleanText(cell?.text)
      if (text) return text
    }
  }
  return ''
}

// ── Subitem normaliser (also exposes the fields ProjectExpand renders) ──────

// Extract a "From – To" pair out of a Monday timeline cell. The cell's `text`
// field is "YYYY-MM-DD - YYYY-MM-DD" when set; `value` is JSON {from, to}.
function parseTimeline(cell: any): { from: string | null; to: string | null } {
  if (!cell) return { from: null, to: null }
  try {
    const v = cell.value ? JSON.parse(cell.value) : null
    if (v?.from || v?.to) return { from: v.from ?? null, to: v.to ?? null }
  } catch {}
  const m = String(cell.text ?? '').match(/(\d{4}-\d{2}-\d{2})\s*-\s*(\d{4}-\d{2}-\d{2})/)
  if (m) return { from: m[1], to: m[2] }
  return { from: null, to: null }
}

export function normalizeMondaySubitem(sub: any, parentColumns: any[], subColumns?: any[]) {
  const cols = (subColumns && subColumns.length > 0) ? subColumns : parentColumns
  const checked = extractCompletedCheckbox(sub, cols)
  const rawStatus = extractSubitemStatus(sub, cols)

  const timeline = parseTimeline(getCellByTitle(sub, cols, '🚫 Turnaround Timeline') ?? getCellByTitle(sub, cols, 'Turnaround Timeline'))

  return {
    id:       sub.id,
    name:     sub.name,
    status:   checked ? 'Done' : rawStatus,
    due_date: getTextByTitle(sub, cols, '🚫 Plan Date Completed') ?? getTextByTitle(sub, cols, 'Plan Date Completed'),

    // Extended fields surfaced by the project detail panel.
    role:                 getTextByTitle(sub, cols, '🚫 Role') ?? getTextByTitle(sub, cols, 'Role'),
    task_owner:           getTextByTitle(sub, cols, 'Task Owner'),
    turnaround_start:     parseDateOrNull(timeline.from),
    turnaround_end:       parseDateOrNull(timeline.to),
    c_approval_files:     parseFiles(getCellByTitle(sub, cols, 'C. Approval Files')),
    c_approval_feedback:  getTextByTitle(sub, cols, 'C. Approval Feedback'),
    c_amend_files:        parseFiles(getCellByTitle(sub, cols, 'C. Amend Files')),
    c_approval_status:    getTextByTitle(sub, cols, 'C. Approval Status'),
    c_approval_update:    parseDateOrNull(getTextByTitle(sub, cols, 'C. Approval update')),
    c_approver:           getTextByTitle(sub, cols, 'C. Approver'),
  }
}

// ── Project normaliser ──────────────────────────────────────────────────────

export type NormalizedProject = {
  id: string
  name: string
  status: string
  stage: string | null
  fast_track: string | null
  business_unit: string | null
  brand: string | null
  project_template: string | null
  category: string
  p_kick_off: string | null
  next_c_review_date: string | null
  est_end_date: string | null
  current_stage_eta: string | null
  current_stage: string | null
  est_hours_to_complete: string | null
  project_email: string | null
  fc_end_month_a: number | null
  fc_end_month_b: number | null
  act_mtd_hrs: number | null
  fc_to_come_hrs: number | null
  run_rate_forecast: number | null
  c_approval_status: string | null
  c_approval_files: MondayFile[]
  client_submission_files: MondayFile[]
  q_files: MondayFile[]
  contact_name: string | null
  progress: number
  company_id: string | undefined
  client_email: string | null
  // Extended detail fields surfaced on the project detail panel.
  sla_met: string | null
  client_v0_review_start: string | null
  client_v0_review_end:   string | null
  client_v0_approval_wd:  string | null
  fc_end_month_f:         string | null
  act_mtd_f:              string | null
  act_hrs_f:              string | null
  version_number:         string | null
  version_cat:            string | null
  act_hours_td:           string | null
}

export function normalizeMondayItem(
  item: any,
  columns: any[],
  companyId?: string,
  subColumns?: any[],
): NormalizedProject {
  const stage           = getTextByTitle(item, columns, 'Stage')
  const fastTrack       = getTextByTitle(item, columns, 'Priority / Urgency')
  const businessUnit    = getTextByTitle(item, columns, 'Business Unit')
  const brand           = getTextByTitle(item, columns, 'Brands')
  const projectTemplate = getTextByTitle(item, columns, 'Project Template')

  const kickOff       = parseDateOrNull(getTextByTitle(item, columns, 'P. Kick-Off'))
  const nextReview    = parseDateOrNull(getTextByTitle(item, columns, 'Next C. Review Date'))
  const estEnd        = parseDateOrNull(
    getTextByTitle(item, columns, '🚫 Est. End Date') ?? getTextByTitle(item, columns, 'Est. End Date')
  )
  const stageEta      = parseDateOrNull(getTextByTitle(item, columns, 'Current Stage Est. Complete Date'))
  const currentStage  = getTextByTitle(item, columns, 'Current Stage')
  const estHours      = getTextByTitle(item, columns, '🚫 Est. Hours to Complete')
                     ?? getTextByTitle(item, columns, 'Est. Hours to Complete')
  const projectEmail  = getTextByTitle(item, columns, '🚫 Project Email')

  const fcA = parseNumber(getTextByTitle(item, columns, 'F/C to end of month Ni'))
  const fcB = parseNumber(getTextByTitle(item, columns, 'F/C to end of month NUi'))

  // Retainer-dashboard inputs.
  const actMtdHrs        = parseNumber(getTextByTitle(item, columns, 'ACT MTD NUi'))
  const fcToComeHrs      = parseNumber(getTextByTitle(item, columns, 'F/C to come NUi'))
  const runRateForecast  = parseNumber(getTextByTitle(item, columns, 'Run-rate forecast F'))

  const cApprovalStatus = getTextByTitle(item, columns, 'C. Approval Status')
  const cApprovalFiles  = parseFiles(getCellByTitle(item, columns, 'C. Approval files'))
  const clientFiles     = parseFiles(getCellByTitle(item, columns, 'Client Submission Files'))
  const qFiles          = parseFiles(
    getCellByTitle(item, columns, '🚫 Q. Files') ?? getCellByTitle(item, columns, 'Q. Files')
  )

  const contactCell = getCellByTitle(item, columns, '📒C. Contact')
                  ?? getCellByTitle(item, columns, 'C. Contact')
  const contactName = (() => {
    const text = cleanText(contactCell?.text)
    if (!text) return null
    return text.split(',')[0]?.trim() ?? null
  })()

  // Client email mirror — gates per-project visibility for client users.
  // Sourced from the Monday "C. Email" mirror column on the v3i / LIVE boards.
  const clientEmail = getTextByTitle(item, columns, 'C. Email')

  // Extended detail fields rendered on ProjectExpand.
  const slaMet              = getTextByTitle(item, columns, 'SLA Met?')
  const cv0Start            = parseDateOrNull(getTextByTitle(item, columns, 'C. Rev v0 Start'))
  const cv0End              = parseDateOrNull(getTextByTitle(item, columns, 'C. Rev v0 End'))
  const cv0ApprovalWd       = getTextByTitle(item, columns, 'C. v0 w.d.')
  const fcEndMonthF         = getTextByTitle(item, columns, 'F/C to end of month F')
  const actMtdF             = getTextByTitle(item, columns, 'ACT MTD F')
  const actHrsF             = getTextByTitle(item, columns, 'ACT hrs F')
  const versionNumber       = getTextByTitle(item, columns, 'Version #')
  const versionCat          = getTextByTitle(item, columns, 'Version Cat')
  const actHoursTd          = getTextByTitle(item, columns, 'TBD 🚫 Act. Hours TD')
                           ?? getTextByTitle(item, columns, 'TBD Act. Hours TD')

  return {
    id:                      item.id,
    name:                    item.name,
    status:                  stage ?? '',
    stage,
    fast_track:              fastTrack,
    business_unit:           businessUnit,
    brand,
    project_template:        projectTemplate,
    category:                item.group?.title ?? '',
    p_kick_off:              kickOff,
    next_c_review_date:      nextReview,
    est_end_date:            estEnd,
    current_stage_eta:       stageEta,
    current_stage:           currentStage,
    est_hours_to_complete:   estHours,
    project_email:           projectEmail,
    fc_end_month_a:          fcA,
    fc_end_month_b:          fcB,
    act_mtd_hrs:             actMtdHrs,
    fc_to_come_hrs:          fcToComeHrs,
    run_rate_forecast:       runRateForecast,
    c_approval_status:       cApprovalStatus,
    c_approval_files:        cApprovalFiles,
    client_submission_files: clientFiles,
    q_files:                 qFiles,
    contact_name:            contactName,
    progress:                computeProgress(item, columns, stage ?? '', subColumns),
    company_id:              companyId,
    client_email:            clientEmail,
    sla_met:                 slaMet,
    client_v0_review_start:  cv0Start,
    client_v0_review_end:    cv0End,
    client_v0_approval_wd:   cv0ApprovalWd,
    fc_end_month_f:          fcEndMonthF,
    act_mtd_f:               actMtdF,
    act_hrs_f:               actHrsF,
    version_number:          versionNumber,
    version_cat:             versionCat,
    act_hours_td:            actHoursTd,
  }
}

// ── Progress (subitem completion rollup) ────────────────────────────────────

export function computeProgress(
  item: any,
  columns: any[],
  statusText: string,
  subColumns?: any[],
): number {
  const subs = item.subitems ?? []
  if (subs.length > 0) {
    const cols = (subColumns && subColumns.length > 0) ? subColumns : columns
    const done = subs.filter((s: any) => {
      if (extractCompletedCheckbox(s, cols)) return true
      const t = extractSubitemStatus(s, cols).toLowerCase()
      return t === 'done' || t.includes('complet')
    }).length
    return Math.round((done / subs.length) * 100)
  }
  const s = statusText.toLowerCase()
  if (s.includes('archiv') || s === 'done' || s.includes('complet')) return 100
  if (s.includes('progress') || s.includes('working')) return 50
  return 0
}

// ── UI helpers (unchanged) ──────────────────────────────────────────────────

export function clientFriendlyStatus(status: string | null | undefined): string {
  if (!status) return 'Not Started'
  const s = status.toLowerCase()
  if (isCompleted(status)) return 'Completed'
  if (s.includes('stuck')) return 'Needs Attention'
  if (s.includes('on hold') || s.includes('feedback') || s.includes('waiting') || s.includes('approval')) return 'Awaiting Your Input'
  if (s.includes('review')) return 'In Review'
  if (s.includes('progress') || s.includes('working')) return 'In Progress'
  if (s === 'not started' || s === '') return 'Not Started'
  return status
}

export function isRunningLate(project: { next_c_review_date?: string | null; est_end_date?: string | null; due_date?: string | null; status?: string | null; category?: string | null }): boolean {
  if (isCompleted(project.status ?? '')) return false
  if (isCompletedOrArchivedGroup(project.category)) return false
  // Prefer next_c_review_date (the active deadline), fall back to est_end_date,
  // then to legacy due_date for any rows pre-template-v3i.
  const raw = project.next_c_review_date ?? project.est_end_date ?? project.due_date ?? null
  if (!raw) return false
  const due = new Date(raw)
  if (Number.isNaN(due.getTime())) return false
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return due.getTime() < today.getTime()
}

export function isCompleted(status: string) {
  const s = status.toLowerCase()
  return s === 'completed' || s === 'done' || s.includes('complet') || s.includes('archiv')
}

export function isAwaitingFeedback(status: string) {
  const s = status.toLowerCase()
  return s === 'awaiting feedback' || s.includes('feedback') || s.includes('stuck') || s.includes('waiting') || s.includes('on approval')
}

// Projects in Monday groups like "On Hold - Waiting on client/Quote approval etc."
// are surfaced in the Approvals tab instead of the Projects tab.
export function isOnHoldGroup(category: string | null | undefined) {
  if (!category) return false
  return category.toLowerCase().includes('on hold')
}

// Projects in Monday groups titled "Completed" / "Archived" only appear under
// the Completed filter — they're hidden from Active and All on Projects.
export function isCompletedOrArchivedGroup(category: string | null | undefined) {
  if (!category) return false
  const c = category.toLowerCase()
  return c.includes('complet') || c.includes('archiv')
}

// "Pending" approvals — projects whose C. Approval Status sits at the
// initial / out-for-review labels. ('On Approval' = sent + waiting,
// 'Send out for approval' = staged but not yet sent, on the Monday board.)
export function isPendingApproval(c_approval_status: string | null | undefined) {
  if (!c_approval_status) return false
  const s = c_approval_status.toLowerCase()
  return s === 'on approval' || s === 'send out for approval' || s.includes('sending')
}

// Broader approval signal used by the /approvals page: a project is awaiting
// approval if its current stage / Stage column contains "approv", OR any of
// its currently-active subitems is named with "approv". This catches Monday
// stages like "Awaiting Client Approval" / "Out for Approval" plus subitem
// rows like "Approve creative" without depending on the C. Approval Status
// pulldown being set explicitly.
export function projectAwaitingApproval(project: any): boolean {
  const matches = (s: string | null | undefined) => (s ?? '').toLowerCase().includes('approv')
  if (matches(project?.current_stage)) return true
  if (matches(project?.stage))         return true
  const tasks = Array.isArray(project?.tasks) ? project.tasks : []
  return tasks.some((t: any) =>
    t?.monday_state === 'active'
    && !isCompleted(t?.status ?? '')
    && matches(t?.name)
  )
}

// ── Dashboard helpers (unchanged surface area) ──────────────────────────────

export function getCurrentTask(tasks: any[] | null | undefined) {
  if (!Array.isArray(tasks)) return null
  const active = tasks
    .filter((t: any) => t?.monday_state === 'active' && !isCompleted(t?.status ?? ''))
    .sort((a: any, b: any) => {
      const sa = a.sort_order ?? 0, sb = b.sort_order ?? 0
      if (sa !== sb) return sa - sb
      const ca = a.created_at ? new Date(a.created_at).getTime() : 0
      const cb = b.created_at ? new Date(b.created_at).getTime() : 0
      return ca - cb
    })
  return active[0] ?? null
}

export type FeedbackBucket = 'quote' | 'approve' | null

export function taskFeedbackBucket(taskName: string | null | undefined): FeedbackBucket {
  if (!taskName) return null
  const n = taskName.toLowerCase()
  if (n.includes('quot'))   return 'quote'
  if (n.includes('approv')) return 'approve'
  return null
}

export function projectFeedbackBucket(project: any): FeedbackBucket {
  // First check the explicit C. Approval Status field — that's the strongest
  // signal that we're awaiting a client decision.
  if (isPendingApproval(project?.c_approval_status)) return 'approve'
  const current = getCurrentTask(project?.tasks)
  return taskFeedbackBucket(current?.name)
}
