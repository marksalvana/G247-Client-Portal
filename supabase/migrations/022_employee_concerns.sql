-- ─────────────────────────────────────────────────────────────────────────────
-- Employee concerns (Employee Portal → HR)
--
--   • employee_concerns         — a confidential report filed by an employee
--                                 (bullying, discrimination, safety, …),
--                                 optionally naming the person it's about.
--   • employee_concern_updates  — the case timeline: status changes, messages
--                                 between HR and the reporter, and internal
--                                 HR notes (never shown to the reporter).
--
-- Confidentiality (enforced here with RLS, and again in /api/concerns/*):
--   • The reporter sees their own report and the non-internal timeline.
--   • HR (is_hr()) sees every report EXCEPT reports about themselves, and
--     can't read the internal notes on a report they filed themselves.
--   • The person a report is about never sees it (unless they're the
--     reporter, which the API doesn't allow).
--
-- All writes go through the server (/api/concerns/*, service role) after
-- validation; users only get SELECT. Reports are kept when an account is
-- permanently deleted (ids are set to null; name snapshots remain) because
-- they are HR case records.
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.employee_concerns (
  id              uuid primary key default uuid_generate_v4(),
  ref_no          bigint generated always as identity unique,   -- shown as C-0001
  reporter_id     uuid references public.profiles(id) on delete set null,
  reporter_name   text not null,                                -- snapshot at submission
  category        text not null,
  subject_user_id uuid references public.profiles(id) on delete set null,
  subject_name    text,                                         -- snapshot, or free text for people outside the staff list
  incident_date   date,
  description     text not null,
  witnesses       text,
  urgent          boolean not null default false,
  status          text not null default 'new',
  assigned_to     uuid references public.profiles(id) on delete set null,
  resolution      text,                                         -- outcome, shown to the reporter
  resolved_by     uuid references public.profiles(id) on delete set null,
  resolved_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint employee_concerns_category_check check (category in
    ('bullying','sexual_harassment','discrimination','misconduct','health_safety','interpersonal','wellbeing','other')),
  constraint employee_concerns_status_check check (status in ('new','in_review','resolved','withdrawn')),
  constraint employee_concerns_description_len check (char_length(description) between 20 and 5000),
  constraint employee_concerns_not_self check (subject_user_id is null or subject_user_id is distinct from reporter_id),
  constraint employee_concerns_resolution_check check (status <> 'resolved' or coalesce(btrim(resolution), '') <> '')
);
create index if not exists employee_concerns_status_idx   on public.employee_concerns (status, created_at desc);
create index if not exists employee_concerns_reporter_idx on public.employee_concerns (reporter_id, created_at desc);
create index if not exists employee_concerns_subject_idx  on public.employee_concerns (subject_user_id);

drop trigger if exists employee_concerns_touch on public.employee_concerns;
create trigger employee_concerns_touch before update on public.employee_concerns
  for each row execute function public.touch_updated_at();

create table if not exists public.employee_concern_updates (
  id          uuid primary key default uuid_generate_v4(),
  concern_id  uuid not null references public.employee_concerns(id) on delete cascade,
  author_id   uuid references public.profiles(id) on delete set null,
  author_role text not null check (author_role in ('reporter','hr')),
  kind        text not null check (kind in ('status','message','note')),
  internal    boolean not null default false,      -- HR-only (internal notes)
  status      text,                                -- new status, for kind = 'status'
  body        text,
  created_at  timestamptz not null default now(),
  check (kind <> 'note' or internal),              -- notes are always internal
  check (kind <> 'message' or (not internal and coalesce(btrim(body), '') <> '')),
  check (kind <> 'status' or status in ('new','in_review','resolved','withdrawn'))
);
create index if not exists employee_concern_updates_concern_idx on public.employee_concern_updates (concern_id, created_at);

-- ── RLS ─────────────────────────────────────────────────────────────────────
alter table public.employee_concerns        enable row level security;
alter table public.employee_concern_updates enable row level security;

drop policy if exists "employee_concerns_select" on public.employee_concerns;
create policy "employee_concerns_select" on public.employee_concerns
  for select using (
    reporter_id = auth.uid()
    or (public.is_hr() and subject_user_id is distinct from auth.uid())
  );

drop policy if exists "employee_concern_updates_select" on public.employee_concern_updates;
create policy "employee_concern_updates_select" on public.employee_concern_updates
  for select using (exists (
    select 1 from public.employee_concerns c
    where c.id = employee_concern_updates.concern_id
      and (
        (c.reporter_id = auth.uid() and not employee_concern_updates.internal)
        or (public.is_hr()
            and c.subject_user_id is distinct from auth.uid()
            and c.reporter_id     is distinct from auth.uid())
      )
  ));
-- No insert / update / delete policies: writes go through /api/concerns/*.
