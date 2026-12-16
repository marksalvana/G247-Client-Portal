-- ─────────────────────────────────────────────────────────────────────────────
-- Company-wide announcements (HR → everyone on the Employee Portal)
--
--   • An announcement is ACTIVE while starts_at <= now() and (ends_at is null
--     or ends_at > now()). HR can post now, schedule ahead, set an end date, or
--     end it early (ends_at = now()).
--   • Active announcements are shown first on every employee's dashboard; when
--     none is active, the dashboard section isn't shown.
--   • Staff can read ACTIVE announcements only; HR (is_hr()) reads all of
--     them. Writes go through /api/hr/announcements (service role) after
--     validation — users only get SELECT.
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.announcements (
  id          uuid primary key default uuid_generate_v4(),
  title       text not null,
  body        text not null,                        -- Markdown subset (components/lms/markdown.tsx)
  important   boolean not null default false,       -- highlighted and listed first
  starts_at   timestamptz not null default now(),
  ends_at     timestamptz,                          -- null = until HR ends it
  created_by  uuid references public.profiles(id) on delete set null,
  author_name text not null,                        -- snapshot (employees can't read other profiles)
  updated_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint announcements_title_len check (char_length(btrim(title)) between 1 and 120),
  constraint announcements_body_len  check (char_length(btrim(body)) between 1 and 5000),
  constraint announcements_window    check (ends_at is null or ends_at > starts_at)
);
create index if not exists announcements_window_idx on public.announcements (starts_at, ends_at);

drop trigger if exists announcements_touch on public.announcements;
create trigger announcements_touch before update on public.announcements
  for each row execute function public.touch_updated_at();

alter table public.announcements enable row level security;

drop policy if exists "announcements_select" on public.announcements;
create policy "announcements_select" on public.announcements
  for select using (
    public.is_hr()
    or (public.is_employee() and starts_at <= now() and (ends_at is null or ends_at > now()))
  );
-- No insert / update / delete policies: writes go through /api/hr/announcements.
