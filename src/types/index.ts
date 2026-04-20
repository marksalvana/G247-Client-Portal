export type UserRole = 'superadmin' | 'pm' | 'client_admin' | 'client_user'

export interface Profile {
  id: string
  email: string
  name: string
  role: UserRole
  company_id: string | null
  avatar_initials: string
  created_at: string
}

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
