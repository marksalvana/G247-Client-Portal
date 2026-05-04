-- ─────────────────────────────────────────────────────────────────────────────
-- Standardise on Monday template "Client Board Template v3i".
-- Adds the project columns the new template surfaces and wipes Monday-derived
-- rows so the next sync becomes the source of truth. Legacy columns
-- (priority / description / due_date / start_date / sort_order / assignee_id)
-- are left in place and will be dropped in a follow-up cleanup migration once
-- the new code is deployed.
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.projects
  add column if not exists stage                   text,
  add column if not exists current_stage           text,
  add column if not exists p_kick_off              date,
  add column if not exists next_c_review_date      date,
  add column if not exists est_end_date            date,
  add column if not exists current_stage_eta       date,
  add column if not exists est_hours_to_complete   text,
  add column if not exists project_email           text,
  add column if not exists business_unit           text,
  add column if not exists contact_name            text,
  add column if not exists fast_track              text,
  add column if not exists fc_end_month_a          numeric,
  add column if not exists fc_end_month_b          numeric,
  add column if not exists c_approval_status       text,
  add column if not exists c_approval_files        jsonb not null default '[]'::jsonb,
  add column if not exists client_submission_files jsonb not null default '[]'::jsonb,
  add column if not exists q_files                 jsonb not null default '[]'::jsonb;

create index if not exists projects_stage_idx              on public.projects (stage);
create index if not exists projects_c_approval_status_idx  on public.projects (c_approval_status);
create index if not exists projects_business_unit_idx      on public.projects (business_unit);

-- Wipe Monday-derived rows so the next sync is clean.
-- Cascades to tasks, project_comments, task_comments via FK.
truncate table public.projects restart identity cascade;
