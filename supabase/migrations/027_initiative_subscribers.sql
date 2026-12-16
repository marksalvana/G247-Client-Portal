-- ─────────────────────────────────────────────────────────────────────────────
-- Initiatives: subscribers instead of automatic supervisor / HR access
--
-- Planning → My Initiatives:     your own plans and initiatives. You choose
--                                your subscribers (e.g. the person you report to).
-- Planning → Review Initiatives: the plans of colleagues who subscribed you.
--
--   • initiative_subscribers — (owner_id, subscriber_id): subscriber can view
--                              all of owner's initiatives, weekly plans and notes,
--                              and leave feedback. Chosen by the owner; a
--                              subscriber can also unsubscribe themselves.
--   • initiative_feedback    — one feedback per subscriber per week (replaces the
--                              single supervisor_* columns on initiative_week_notes).
--
-- Visibility is now: the owner and their subscribers only (no automatic access
-- for the manager on record or HR). Writes still go through /api/initiatives/*.
-- Existing supervisor feedback is moved to initiative_feedback, and its author
-- is subscribed so they keep access to what they reviewed.
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.initiative_subscribers (
  owner_id      uuid not null references public.profiles(id) on delete cascade,
  subscriber_id uuid not null references public.profiles(id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (owner_id, subscriber_id),
  constraint initiative_subscribers_not_self check (owner_id <> subscriber_id)
);
create index if not exists initiative_subscribers_subscriber_idx on public.initiative_subscribers (subscriber_id);

create table if not exists public.initiative_feedback (
  id            uuid primary key default uuid_generate_v4(),
  owner_id      uuid not null references public.profiles(id) on delete cascade,
  week_start    date not null,
  reviewer_id   uuid references public.profiles(id) on delete set null,
  reviewer_name text not null,               -- snapshot (owners can't read other profiles)
  comment       text not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint initiative_feedback_week_check    check (extract(isodow from week_start) = 1),
  constraint initiative_feedback_comment_check check (length(btrim(comment)) between 1 and 2000),
  constraint initiative_feedback_one_per_week  unique (owner_id, week_start, reviewer_id)
);
create index if not exists initiative_feedback_owner_week_idx on public.initiative_feedback (owner_id, week_start);

drop trigger if exists initiative_feedback_touch on public.initiative_feedback;
create trigger initiative_feedback_touch before update on public.initiative_feedback
  for each row execute function public.touch_updated_at();

-- Move existing supervisor feedback (migration 026) and keep its author's access.
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'initiative_week_notes' and column_name = 'supervisor_comment') then
    insert into public.initiative_subscribers (owner_id, subscriber_id)
    select distinct owner_id, supervisor_id from public.initiative_week_notes
     where supervisor_id is not null and supervisor_id <> owner_id
    on conflict do nothing;
    insert into public.initiative_feedback (owner_id, week_start, reviewer_id, reviewer_name, comment, created_at, updated_at)
    select owner_id, week_start, supervisor_id, coalesce(supervisor_name, 'Supervisor'), supervisor_comment,
           coalesce(supervisor_commented_at, now()), coalesce(supervisor_commented_at, now())
      from public.initiative_week_notes
     where coalesce(btrim(supervisor_comment), '') <> ''
    on conflict do nothing;
  end if;
end $$;

alter table public.initiative_week_notes
  drop column if exists supervisor_comment,
  drop column if exists supervisor_id,
  drop column if exists supervisor_name,
  drop column if exists supervisor_commented_at;

-- Owner or subscriber (active staff only).
create or replace function public.can_view_initiatives(p_owner uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select public.is_employee() and (
    p_owner = auth.uid()
    or exists (select 1 from public.initiative_subscribers s where s.owner_id = p_owner and s.subscriber_id = auth.uid())
  )
$$;

alter table public.initiative_subscribers enable row level security;
alter table public.initiative_feedback    enable row level security;

drop policy if exists "initiative_subscribers_select" on public.initiative_subscribers;
create policy "initiative_subscribers_select" on public.initiative_subscribers
  for select using (public.is_employee() and (owner_id = auth.uid() or subscriber_id = auth.uid()));
drop policy if exists "initiative_feedback_select" on public.initiative_feedback;
create policy "initiative_feedback_select" on public.initiative_feedback
  for select using (public.can_view_initiatives(owner_id));
-- No insert / update / delete policies: writes go through the API routes.
