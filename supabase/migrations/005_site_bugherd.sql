-- ─────────────────────────────────────────────────────────────────────────────
-- Sites: BugHerd project id for dashboard stats
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.sites
  add column if not exists bugherd_project_id text;
