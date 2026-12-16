-- ─────────────────────────────────────────────────────────────────────────────
-- Initiatives: move unfinished ones to next week automatically on Sunday
--
-- Every initiative that isn't done (not started / in progress / blocked) and
-- wasn't already moved to next week is carried over to next week on Sunday at
-- 11 pm company time (Australia/Sydney — still Sunday evening in Manila).
--
--   • initiatives_rollover_week(now) — the week open initiatives belong in:
--       this week, or next week from Sunday 23:00 (Sydney) onwards.
--   • initiatives_roll_over(now)     — carries every open initiative in an
--       earlier week over to that week (active staff only): the old row stays
--       as 'carried_over' (history), a copy goes into the target week with
--       carried_from_id → old row and carry_count + 1. Idempotent and safe to
--       run concurrently (carried_from_id is unique). Returns how many moved.
--   • pg_cron job 'initiatives-rollover' runs it every 15 minutes, so the
--     Sunday 23:00 move happens on time and any missed run is caught up.
--     (Only where pg_cron is installed, e.g. Supabase; enable it under
--     Database → Extensions. Locally the app's on-view carry-over covers it.)
--
-- The app applies the same rule when pages load (src/lib/initiatives), so
-- nothing depends on the job having run yet.
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function public.initiatives_rollover_week(p_now timestamptz default now())
returns date language sql stable set search_path = public as $$
  select (date_trunc('week', p_now at time zone 'Australia/Sydney'))::date
       + case when extract(isodow from p_now at time zone 'Australia/Sydney') = 7
               and extract(hour   from p_now at time zone 'Australia/Sydney') >= 23 then 7 else 0 end
$$;

create or replace function public.initiatives_roll_over(p_now timestamptz default now())
returns integer language plpgsql security definer set search_path = public as $$
declare
  target date := public.initiatives_rollover_week(p_now);
  moved  integer;
begin
  with stale as (
    select i.* from public.initiatives i
      join public.profiles p on p.id = i.owner_id and p.employee_status = 'active'
     where i.status in ('not_started', 'in_progress', 'blocked') and i.week_start < target
       for update of i
  ), copies as (
    insert into public.initiatives (owner_id, title, description, week_start, status, origin_week, carried_from_id, carry_count)
    select owner_id, title, description, target, status, origin_week, id, carry_count + 1 from stale
    on conflict (carried_from_id) do nothing
    returning 1
  )
  update public.initiatives i set status = 'carried_over'
    from stale s where i.id = s.id;
  get diagnostics moved = row_count;
  return moved;
end $$;

-- Only the scheduler / server may run it (not callable through the REST API).
revoke execute on function public.initiatives_roll_over(timestamptz) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron')
     and current_setting('shared_preload_libraries', true) like '%pg_cron%' then
    create extension if not exists pg_cron;
    perform cron.unschedule(jobid) from cron.job where jobname = 'initiatives-rollover';
    perform cron.schedule('initiatives-rollover', '*/15 * * * *', 'select public.initiatives_roll_over()');
  else
    raise notice 'pg_cron is not available: initiatives-rollover not scheduled (the app carries initiatives over when pages load).';
  end if;
end $$;
