-- ─────────────────────────────────────────────────────────────────────────────
-- Fix: replace partial unique indexes with plain unique indexes.
--
-- supabase-js upsert({ onConflict: 'monday_item_id' }) emits a bare
-- ON CONFLICT (monday_item_id) with no WHERE predicate. PostgreSQL only
-- selects a partial unique index as the arbiter when the statement's WHERE
-- clause matches the index predicate — which PostgREST doesn't provide.
-- Result: "no unique or exclusion constraint matching the ON CONFLICT
-- specification" on every sync attempt.
--
-- Plain unique indexes allow multiple NULLs in PostgreSQL, so manually-created
-- rows without a Monday id are still permitted.
-- ─────────────────────────────────────────────────────────────────────────────

drop index if exists public.projects_monday_item_id_idx;
drop index if exists public.tasks_monday_subitem_id_idx;

create unique index if not exists projects_monday_item_id_key
  on public.projects(monday_item_id);

create unique index if not exists tasks_monday_subitem_id_key
  on public.tasks(monday_subitem_id);
