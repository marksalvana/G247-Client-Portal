-- ─────────────────────────────────────────────────────────────────────────────
-- Per-project Project Template — sourced from the Monday "Project Template"
-- status column (id `status` on the v3i / LIVE boards, with labels like
-- "Cat Ads", "Approved Emails", "Complex changes", etc.). Drives the
-- Project Template filter dropdown on /projects.
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.projects
  add column if not exists project_template text;
