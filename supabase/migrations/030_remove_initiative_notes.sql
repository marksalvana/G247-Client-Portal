-- ─────────────────────────────────────────────────────────────────────────────
-- Initiatives: remove the weekly "Notes for my subscribers"
--
-- The weekly note (initiative_week_notes, migration 027) is no longer part of
-- the tool. Subscribers' feedback (initiative_feedback) stays. My Initiatives
-- now shows a log of initiatives completed in the last month instead (read
-- from initiatives.done_at; no schema change needed).
-- ─────────────────────────────────────────────────────────────────────────────

drop table if exists public.initiative_week_notes;

-- Completed log: an owner's done initiatives by completion date.
create index if not exists initiatives_done_idx on public.initiatives (owner_id, done_at desc) where status = 'done';
