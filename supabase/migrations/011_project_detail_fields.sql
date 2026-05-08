-- ─────────────────────────────────────────────────────────────────────────────
-- Extra Monday columns surfaced on the project detail panel (ProjectExpand).
--
-- Project-level (parent board) — sourced from the v3i template columns:
--   sla_met                  ← "SLA Met?"                  (status)
--   client_v0_review_start   ← "C. Rev v0 Start"           (date)
--   client_v0_review_end     ← "C. Rev v0 End"             (date)
--   client_v0_approval_wd    ← "C. v0 w.d."                (formula display)
--   fc_end_month_f           ← "F/C to end of month F"     (formula display)
--   act_mtd_f                ← "ACT MTD F"                 (formula display)
--   act_hrs_f                ← "ACT hrs F"                 (formula display)
--   version_number           ← "Version #"                 (mirror display)
--   version_cat              ← "Version Cat"               (formula display)
--   act_hours_td             ← "TBD 🚫 Act. Hours TD"      (mirror display)
--
-- Task-level (subitem board) — surfaced under the "Current Stage" subsection:
--   role                     ← "🚫 Role"                   (status)
--   task_owner               ← "Task Owner"                (people display name)
--   turnaround_start         ← "🚫 Turnaround Timeline"    (timeline.from)
--   turnaround_end           ← "🚫 Turnaround Timeline"    (timeline.to)
--   c_approval_files         ← "C. Approval Files"         (file)
--   c_approval_feedback      ← "C. Approval Feedback"      (text)
--   c_amend_files            ← "C. Amend Files"            (file)
--   c_approval_status        ← "C. Approval Status"        (status)
--   c_approval_update        ← "C. Approval update"        (date)
--   c_approver               ← "C. Approver"               (text)
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.projects
  add column if not exists sla_met                 text,
  add column if not exists client_v0_review_start  date,
  add column if not exists client_v0_review_end    date,
  add column if not exists client_v0_approval_wd   text,
  add column if not exists fc_end_month_f          text,
  add column if not exists act_mtd_f               text,
  add column if not exists act_hrs_f               text,
  add column if not exists version_number          text,
  add column if not exists version_cat             text,
  add column if not exists act_hours_td            text;

alter table public.tasks
  add column if not exists role                  text,
  add column if not exists task_owner            text,
  add column if not exists turnaround_start      date,
  add column if not exists turnaround_end        date,
  add column if not exists c_approval_files      jsonb,
  add column if not exists c_approval_feedback   text,
  add column if not exists c_amend_files         jsonb,
  add column if not exists c_approval_status     text,
  add column if not exists c_approval_update     date,
  add column if not exists c_approver            text;
