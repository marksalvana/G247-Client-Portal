-- ─────────────────────────────────────────────────────────────────────────────
-- Default projects.monday_state / tasks.monday_state to 'active' and
-- backfill any rows that still have NULL. Read queries now filter on
-- monday_state = 'active' (instead of != 'deleted'), so NULL rows were
-- silently disappearing from the UI.
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.projects alter column monday_state set default 'active';
alter table public.tasks    alter column monday_state set default 'active';

update public.projects set monday_state = 'active' where monday_state is null;
update public.tasks    set monday_state = 'active' where monday_state is null;
