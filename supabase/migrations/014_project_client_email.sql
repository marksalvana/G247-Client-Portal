-- ─────────────────────────────────────────────────────────────────────────────
-- Per-project Client Email — sourced from the Monday "C. Email" mirror column
-- (id `lookup_mm1sq0sk` on the v3i template / LIVE boards). Drives row-level
-- visibility on /projects, /approvals, and the client dashboard: a client
-- user only sees projects whose client_email matches their portal email.
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.projects
  add column if not exists client_email text;

-- Case-insensitive lookup index — the queries match via ilike(email).
create index if not exists projects_client_email_lower_idx
  on public.projects (lower(client_email));
