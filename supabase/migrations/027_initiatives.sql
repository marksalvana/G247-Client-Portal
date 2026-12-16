-- ─────────────────────────────────────────────────────────────────────────────
-- Initiatives planning (Employee Portal → Planning → Initiatives)
--
-- Employees plan their work week by week and report it to their supervisor
-- (profiles.manager_id) at the weekly meeting.
--
--   • initiatives           — programs an employee runs, with a reported status
--                             (on track / at risk / off track / on hold / completed)
--   • initiative_tasks      — the action plan: tasks planned for a week
--                             (week_start = that week's Monday). Optionally
--                             linked to an initiative.
--   • initiative_week_notes — the employee's note for a week (highlights,
--                             blockers) and the supervisor's feedback.
--
-- Carry-over: when a week is over, its open tasks are carried over to the
-- current week. The old row keeps its week and becomes 'carried_over' (so the
-- past week's report stays accurate), and a copy is created in the current
-- week with carried_from_id → old row and carry_count + 1. The unique
-- carried_from_id makes carrying over idempotent. The app does this when the
-- owner's (or their supervisor's) initiatives pages load.
--
-- Visibility (RLS, and again in the API): the owner, their direct supervisor
-- (manager_id) and HR (is_hr()). Writes go through /api/initiatives/* with the
-- service role after validation; users only get SELECT.
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.initiatives (
  id           uuid primary key default uuid_generate_v4(),
  owner_id     uuid not null references public.profiles(id) on delete cascade,
  title        text not null,
  description  text not null default '',
  status       text not null default 'on_track',
  target_date  date,
  completed_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint initiatives_title_check       check (length(btrim(title)) between 1 and 120),
  constraint initiatives_description_check check (length(description) <= 2000),
  constraint initiatives_status_check      check (status in ('on_track','at_risk','off_track','on_hold','completed'))
);
create index if not exists initiatives_owner_idx on public.initiatives (owner_id, status);

create table if not exists public.initiative_tasks (
  id              uuid primary key default uuid_generate_v4(),
  owner_id        uuid not null references public.profiles(id) on delete cascade,
  initiative_id   uuid references public.initiatives(id) on delete cascade,   -- null = not part of an initiative
  title           text not null,
  week_start      date not null,              -- Monday of the week it's planned for
  status          text not null default 'open',
  done_at         timestamptz,
  origin_week     date not null,              -- week it was first planned for (kept when carried over)
  carried_from_id uuid unique references public.initiative_tasks(id) on delete set null,
  carry_count     integer not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint initiative_tasks_title_check  check (length(btrim(title)) between 1 and 200),
  constraint initiative_tasks_status_check check (status in ('open','done','dropped','carried_over')),
  constraint initiative_tasks_week_check   check (extract(isodow from week_start) = 1 and extract(isodow from origin_week) = 1 and origin_week <= week_start),
  constraint initiative_tasks_done_check   check ((status = 'done') = (done_at is not null)),
  constraint initiative_tasks_carry_check  check (carry_count >= 0)
);
create index if not exists initiative_tasks_owner_week_idx on public.initiative_tasks (owner_id, week_start);
create index if not exists initiative_tasks_initiative_idx on public.initiative_tasks (initiative_id);
create index if not exists initiative_tasks_open_idx       on public.initiative_tasks (owner_id, week_start) where status = 'open';

create table if not exists public.initiative_week_notes (
  owner_id                uuid not null references public.profiles(id) on delete cascade,
  week_start              date not null,
  note                    text not null default '',
  supervisor_comment      text,
  supervisor_id           uuid references public.profiles(id) on delete set null,
  supervisor_name         text,                 -- snapshot (employees can't read other profiles)
  supervisor_commented_at timestamptz,
  updated_at              timestamptz not null default now(),
  primary key (owner_id, week_start),
  constraint initiative_week_notes_week_check    check (extract(isodow from week_start) = 1),
  constraint initiative_week_notes_note_check    check (length(note) <= 2000),
  constraint initiative_week_notes_comment_check check (supervisor_comment is null or length(supervisor_comment) <= 2000)
);

drop trigger if exists initiatives_touch on public.initiatives;
create trigger initiatives_touch before update on public.initiatives
  for each row execute function public.touch_updated_at();
drop trigger if exists initiative_tasks_touch on public.initiative_tasks;
create trigger initiative_tasks_touch before update on public.initiative_tasks
  for each row execute function public.touch_updated_at();
drop trigger if exists initiative_week_notes_touch on public.initiative_week_notes;
create trigger initiative_week_notes_touch before update on public.initiative_week_notes
  for each row execute function public.touch_updated_at();

-- Can the current user see `p_owner`'s initiatives? Themselves, their direct
-- supervisor, or HR — and only active staff.
create or replace function public.can_view_initiatives(p_owner uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select public.is_employee() and (
    p_owner = auth.uid()
    or public.is_hr()
    or exists (select 1 from public.profiles o where o.id = p_owner and o.manager_id = auth.uid())
  )
$$;

alter table public.initiatives           enable row level security;
alter table public.initiative_tasks      enable row level security;
alter table public.initiative_week_notes enable row level security;

drop policy if exists "initiatives_select" on public.initiatives;
create policy "initiatives_select" on public.initiatives
  for select using (public.can_view_initiatives(owner_id));
drop policy if exists "initiative_tasks_select" on public.initiative_tasks;
create policy "initiative_tasks_select" on public.initiative_tasks
  for select using (public.can_view_initiatives(owner_id));
drop policy if exists "initiative_week_notes_select" on public.initiative_week_notes;
create policy "initiative_week_notes_select" on public.initiative_week_notes
  for select using (public.can_view_initiatives(owner_id));
-- No insert / update / delete policies: writes go through the API routes.
