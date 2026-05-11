-- ─────────────────────────────────────────────────────────────────────────────
-- One-shot cleanup: keep only projects sourced from the consolidated Monday
-- board "Client Board Template v3i" (board id 18401123784).
--
-- After migrating every client onto this single template board, the projects
-- table still carries rows from earlier per-client boards. This migration:
--
--   1. Deletes projects whose company isn't linked to board 18401123784
--      (i.e. legacy boards or unlinked companies).
--   2. Deletes any project already soft-deleted by an earlier sync run
--      (monday_state = 'deleted'), so they don't keep showing up in joins.
--
-- Cascades:
--   • tasks.project_id    → on delete cascade  → tasks rows drop with the project
--   • task_comments.task_id → cascade           → task comments drop too
--   • project_comments.project_id → cascade
--   • approvals.project_id  → on delete set null (the approval row is kept)
--
-- After running this, click "Sync Monday" once. Any v3i-linked company whose
-- old board still has stale projects in the DB (i.e. monday_item_ids that no
-- longer exist on Monday) will need a manual cleanup — see the optional
-- follow-up query at the bottom.
-- ─────────────────────────────────────────────────────────────────────────────

begin;

delete from public.projects
where company_id is null
   or company_id in (
     select id
     from public.companies
     where monday_board_id is distinct from '18401123784'
   )
   or monday_state = 'deleted';

commit;

-- ─────────────────────────────────────────────────────────────────────────────
-- OPTIONAL follow-up (run AFTER a fresh "Sync Monday" pass):
--
-- The sync only touches items it sees on Monday, so projects from an old
-- board attached to a v3i-linked company won't get their state flipped to
-- 'deleted' automatically — they'll silently sit at their last status.
-- After a successful sync, every active v3i item will have a recent
-- last_synced_at; anything older than the sync window is stale.
--
--   delete from public.projects
--   where last_synced_at < now() - interval '10 minutes';
-- ─────────────────────────────────────────────────────────────────────────────
