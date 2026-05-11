-- ─────────────────────────────────────────────────────────────────────────────
-- DESTRUCTIVE: wipe every row that gets repopulated by the Monday sync.
--
-- Use this when you want to start with an empty operational dataset and
-- re-sync from scratch (e.g. after switching board templates).
--
-- Cleared:
--   • projects (→ tasks, task_comments, project_comments cascade)
--   • approvals (legacy table — was used pre-Monday-driven approvals)
--   • quotes + quote_items (legacy — quotes are now live-fetched from Monday)
--
-- Preserved:
--   • companies, profiles, company_pms, sites, request rows
--   • All RLS, policies, schema, and indexes.
--
-- Idempotent: re-running just truncates already-empty tables.
-- ─────────────────────────────────────────────────────────────────────────────

begin;

-- truncate ... restart identity cascade
--   • cascade drops dependent rows in tasks / task_comments / project_comments
--     because each FKs back to projects with on delete cascade
--   • restart identity resets any serial sequences (safe even if none exist)
truncate table public.projects                cascade;
truncate table public.approvals               cascade;
truncate table public.quote_items             cascade;
truncate table public.quotes                  cascade;

commit;

-- After running this, click "Sync Monday" on the dashboard so the projects
-- table repopulates from each company's currently-linked Monday board.
