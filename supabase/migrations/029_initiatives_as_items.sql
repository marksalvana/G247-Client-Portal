-- ─────────────────────────────────────────────────────────────────────────────
-- Initiatives are the weekly items themselves (no separate tasks)
--
-- Migration 026 had two levels: initiatives (programs) with tasks under them.
-- An initiative is now the thing to complete: each week an employee lists the
-- initiatives they're finishing this week and their targets for next week,
-- and reports each one's status. Unfinished ones carry over to the next week.
--
--   public.initiatives (was initiative_tasks)
--     title, description (details / action plan), week_start, status:
--       not_started · in_progress · blocked   — open (carried over when the week ends)
--       done · dropped                        — closed
--       carried_over                          — an earlier week's copy (history)
--     carry-over columns as before: origin_week, carried_from_id (unique), carry_count
--
-- Conversion: the old program table is dropped; its tasks become initiatives
-- ('open' → 'not_started') and note their program as "Part of: …" in the
-- description. Subscribers, notes and feedback (migration 028) are unchanged.
-- ─────────────────────────────────────────────────────────────────────────────

do $$
begin
  if to_regclass('public.initiative_tasks') is not null then
    alter table public.initiative_tasks add column if not exists description text not null default '';
    update public.initiative_tasks t set description = 'Part of: ' || i.title
      from public.initiatives i where i.id = t.initiative_id;

    drop table public.initiatives cascade;             -- the old programs (drops the tasks' FK to them)
    alter table public.initiative_tasks drop column initiative_id;
    alter table public.initiative_tasks rename to initiatives;

    alter table public.initiatives drop constraint initiative_tasks_status_check;
    update public.initiatives set status = 'not_started' where status = 'open';

    alter table public.initiatives rename constraint initiative_tasks_pkey                 to initiatives_pkey;
    alter table public.initiatives rename constraint initiative_tasks_carried_from_id_key  to initiatives_carried_from_id_key;
    alter table public.initiatives rename constraint initiative_tasks_carried_from_id_fkey to initiatives_carried_from_id_fkey;
    alter table public.initiatives rename constraint initiative_tasks_owner_id_fkey        to initiatives_owner_id_fkey;
    alter table public.initiatives rename constraint initiative_tasks_carry_check          to initiatives_carry_check;
    alter table public.initiatives rename constraint initiative_tasks_done_check           to initiatives_done_check;
    alter table public.initiatives rename constraint initiative_tasks_week_check           to initiatives_week_check;
    alter table public.initiatives rename constraint initiative_tasks_title_check          to initiatives_title_check;
    alter index public.initiative_tasks_owner_week_idx rename to initiatives_owner_week_idx;
    drop index if exists public.initiative_tasks_open_idx;
    alter trigger initiative_tasks_touch on public.initiatives rename to initiatives_touch;
    alter policy "initiative_tasks_select" on public.initiatives rename to "initiatives_select";
  end if;
end $$;

alter table public.initiatives alter column status set default 'not_started';
alter table public.initiatives drop constraint if exists initiatives_status_check;
alter table public.initiatives add constraint initiatives_status_check
  check (status in ('not_started','in_progress','blocked','done','dropped','carried_over'));
alter table public.initiatives drop constraint if exists initiatives_description_check;
alter table public.initiatives add constraint initiatives_description_check check (length(description) <= 2000);
create index if not exists initiatives_open_idx on public.initiatives (owner_id, week_start)
  where status in ('not_started','in_progress','blocked');
