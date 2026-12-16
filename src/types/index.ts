export type UserRole = 'superadmin' | 'pm' | 'client_admin' | 'client_user' | 'employee'

export interface Profile {
  id: string
  email: string
  name: string
  role: UserRole
  company_id: string | null
  avatar_initials: string
  created_at: string
  job_title?: string | null
  department?: string | null
  start_date?: string | null
  avatar_url?: string | null
  is_hr?: boolean
  phone?: string | null
  location?: string | null
  employment_type?: EmploymentType
  manager_id?: string | null
  end_date?: string | null
  employee_status?: 'active' | 'inactive'
  country_code?: string | null   // ISO 3166-1 alpha-2; decides which public holidays apply
}

export type EmploymentType = 'full_time' | 'part_time' | 'casual' | 'contractor'

export interface Company {
  id: string
  name: string
  industry: string
  status: 'active' | 'inactive'
  logo: string
  monday_board_id: string | null
  created_at: string
  pms?: Profile[]
  sites?: Site[]
}

export interface Site {
  id: string
  company_id: string
  name: string
  url: string
  bugherd_url: string
  bugherd_key: string | null
  created_at: string
}

export interface Project {
  id: string
  company_id: string
  pm_id: string | null
  name: string
  status: ProjectStatus
  category: string
  priority: 'High' | 'Medium' | 'Low'
  progress: number
  due_date: string
  start_date: string
  description: string
  monday_item_id: string | null
  created_at: string
  tasks?: Task[]
  pm?: Profile
}

export type ProjectStatus = 'In Progress' | 'In Review' | 'Awaiting Feedback' | 'Completed' | 'Not Started'

export interface Task {
  id: string
  project_id: string
  name: string
  status: TaskStatus
  due_date: string
  assignee_id: string | null
  assignee?: Profile
  comments?: TaskComment[]
}

export type TaskStatus = 'Done' | 'In Progress' | 'Not Started' | 'Awaiting Feedback' | 'In Review'

export interface TaskComment {
  id: string
  task_id: string
  user_id: string
  text: string
  created_at: string
  user?: Profile
}

export interface Request {
  id: string
  company_id: string
  user_id: string
  type: RequestType
  title: string
  description: string
  priority: 'High' | 'Medium' | 'Low'
  status: RequestStatus
  created_at: string
  company?: Company
  user?: Profile
}

export type RequestType = 'new_project' | 'website_change' | 'email_brief' | 'fast_track'
export type RequestStatus = 'Pending Review' | 'Under Review' | 'In Progress' | 'Completed'

export interface Quote {
  id: string
  company_id: string
  title: string
  amount: number
  status: QuoteStatus
  issued_date: string
  expires_date: string
  items?: QuoteItem[]
}

export type QuoteStatus = 'Awaiting Approval' | 'Approved' | 'Declined'

export interface QuoteItem {
  id: string
  quote_id: string
  description: string
  qty: number
  rate: number
}

export interface Approval {
  id: string
  company_id: string
  project_id: string | null
  site_id: string | null
  title: string
  type: 'Design Approval' | 'Website Approval'
  status: ApprovalStatus
  created_at: string
  project?: Project
  site?: Site
}

export type ApprovalStatus = 'Pending' | 'Approved' | 'Changes Requested'

export interface MondayBoard {
  id: string
  name: string
  items_page: {
    items: MondayItem[]
  }
}

export interface MondayItem {
  id: string
  name: string
  state: string
  column_values: { id: string; text: string; value: string }[]
}

// ── Employee portal / LMS ───────────────────────────────────────────────────

export type LessonType = 'text' | 'video' | 'link'
export type AssignmentStatus = 'assigned' | 'in_progress' | 'completed'

export interface Course {
  id: string
  title: string
  description: string
  category: string
  estimated_minutes: number
  required_for_onboarding: boolean
  due_days: number
  requires_acknowledgement: boolean
  acknowledgement_text: string | null
  pass_score: number
  is_published: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

export interface Lesson {
  id: string
  course_id: string
  title: string
  content_type: LessonType
  body: string
  url: string | null
  estimated_minutes: number
  sort_order: number
}

export interface QuizQuestion {
  id: string
  course_id: string
  question: string
  options: string[]
  sort_order: number
}

export interface CourseAssignment {
  id: string
  course_id: string
  user_id: string
  assigned_by: string | null
  assigned_at: string
  due_date: string | null
  status: AssignmentStatus
  progress_percent: number
  started_at: string | null
  completed_at: string | null
  acknowledged_at: string | null
  best_score: number | null
}

export interface EmployeeInvite {
  id: string
  email: string
  full_name: string | null
  job_title: string | null
  department: string | null
  start_date: string | null
  created_at: string
  accepted_at: string | null
}

export interface AccessRequest {
  id: string
  user_id: string
  status: 'pending' | 'approved' | 'declined'
  message: string | null
  created_at: string
  decided_at: string | null
}

// ── Leave management ────────────────────────────────────────────────────────

export interface LeaveType {
  id: string
  code: string
  name: string
  description: string
  color: string
  default_days: number | null   // null = unlimited (e.g. unpaid)
  prorate: boolean              // pro-rata in a starter's first year
  paid: boolean
  is_active: boolean
  sort_order: number
}

export interface LeaveBalance {
  id: string
  user_id: string
  leave_type_id: string
  year: number
  entitled_days: number
  adjustment_days: number
  adjustment_note: string | null
  updated_at: string
}

export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'

export interface LeaveRequest {
  id: string
  user_id: string
  leave_type_id: string
  start_date: string
  end_date: string
  half_day: 'none' | 'am' | 'pm'
  days: number
  reason: string
  status: LeaveStatus
  reviewed_by: string | null
  reviewed_at: string | null
  review_note: string | null
  created_at: string
}

export interface PublicHoliday { date: string; name: string; country_code: string; region?: string | null }

// ── Employee concerns (migration 021) ───────────────────────────────────────
export type ConcernCategory =
  | 'bullying' | 'sexual_harassment' | 'discrimination' | 'misconduct'
  | 'health_safety' | 'interpersonal' | 'wellbeing' | 'other'
export type ConcernStatus = 'new' | 'in_review' | 'resolved' | 'withdrawn'

export interface EmployeeConcern {
  id: string
  ref_no: number
  reporter_id: string | null
  reporter_name: string
  category: ConcernCategory
  subject_user_id: string | null
  subject_name: string | null
  incident_date: string | null
  description: string
  witnesses: string | null
  urgent: boolean
  status: ConcernStatus
  assigned_to: string | null
  resolution: string | null
  resolved_by: string | null
  resolved_at: string | null
  created_at: string
  updated_at: string
}

export interface ConcernUpdate {
  id: string
  concern_id: string
  author_id: string | null
  author_role: 'reporter' | 'hr'
  kind: 'status' | 'message' | 'note'
  internal: boolean
  status: ConcernStatus | null
  body: string | null
  created_at: string
}

// ── Announcements (migration 022) ───────────────────────────────────────────
export interface Announcement {
  id: string
  title: string
  body: string
  important: boolean
  starts_at: string
  ends_at: string | null
  created_by: string | null
  author_name: string
  updated_by: string | null
  created_at: string
  updated_at: string
}

// ── Performance reviews (migration 023) ─────────────────────────────────────
export type ReviewType = 'probation' | 'quarterly' | 'mid_year' | 'annual' | 'ad_hoc'
export type ReviewStatus = 'draft' | 'shared'

export interface PerformanceReview {
  id: string
  employee_id: string
  review_type: ReviewType
  period_start: string
  period_end: string
  review_date: string
  reviewer_id: string | null
  reviewer_name: string
  overall_rating: number | null
  ratings: Record<string, number>
  summary: string | null
  strengths: string | null
  improvements: string | null
  goals: string | null
  status: ReviewStatus
  shared_at: string | null
  shared_by: string | null
  acknowledged_at: string | null
  employee_comment: string | null
  created_by: string | null
  updated_by: string | null
  created_at: string
  updated_at: string
}

// ── Discussion board (migration 024) ────────────────────────────────────────
export type DiscussionCategory = 'general' | 'ideas' | 'questions' | 'work' | 'social'

export interface DiscussionTopic {
  id: string
  author_id: string | null
  category: DiscussionCategory
  title: string
  body: string
  pinned: boolean
  locked: boolean
  upvotes: number
  downvotes: number
  score: number
  comment_count: number
  last_activity_at: string
  edited_at: string | null
  created_at: string
}

export interface DiscussionComment {
  id: string
  topic_id: string
  parent_id: string | null
  author_id: string | null
  body: string
  upvotes: number
  downvotes: number
  score: number
  edited_at: string | null
  deleted_at: string | null
  deleted_by: 'author' | 'moderator' | null
  created_at: string
}

// Public author details shown next to posts.
export interface DiscussionAuthor { id: string; name: string; avatar_initials: string; job_title: string | null }

// ── Initiatives planning (migration 026) ────────────────────────────────────
// An initiative: something to complete in a given week (migration 028).
export interface Initiative {
  id: string
  owner_id: string
  title: string
  description: string          // details / action plan
  week_start: string           // Monday of the week it's planned for
  status: 'not_started' | 'in_progress' | 'blocked' | 'done' | 'dropped' | 'carried_over'
  done_at: string | null
  origin_week: string          // week it was first planned for
  carried_from_id: string | null
  carry_count: number
  created_at: string
  updated_at: string
}

// A subscriber's feedback on one week of someone's plan (migration 027).
export interface InitiativeFeedback {
  id: string
  owner_id: string
  week_start: string
  reviewer_id: string | null
  reviewer_name: string
  comment: string
  created_at: string
  updated_at: string
}
