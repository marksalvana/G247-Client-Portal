-- ─────────────────────────────────────────────────────────────────────────────
-- Leave management (Employee Portal)
--
--   • profiles.is_hr       — HR access (superadmins always have it). Only a
--                            superadmin can grant it (protect_profile_columns).
--   • leave_types          — Annual, Personal/Carer's, … with default yearly days
--                            (NULL = no balance limit, e.g. unpaid leave)
--   • leave_balances       — per employee / type / calendar year: entitlement +
--                            HR adjustments. Used / pending are derived from requests.
--   • leave_requests       — filed by employees, approved / rejected by HR
--   • public_holidays      — excluded when counting leave days
--
-- Requests, decisions and balance changes are written by the server
-- (/api/leave/*, service role) after validation; users only get SELECT.
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.profiles add column if not exists is_hr boolean not null default false;

-- Extend the privileged-column guard from migration 018 with is_hr.
create or replace function public.protect_profile_columns()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') and not coalesce(public.is_superadmin(), false) then
    if new.role       is distinct from old.role
    or new.company_id is distinct from old.company_id
    or new.email      is distinct from old.email
    or new.start_date is distinct from old.start_date
    or new.is_hr      is distinct from old.is_hr then
      raise exception 'Only an administrator can change role, company, email, start date or HR access'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.is_hr()
returns boolean language sql security definer stable set search_path = public as $$
  select coalesce((select role = 'superadmin' or (is_hr and role in ('pm','employee'))
                   from public.profiles where id = auth.uid()), false)
$$;

-- ── Tables ──────────────────────────────────────────────────────────────────
create table if not exists public.leave_types (
  id           uuid primary key default uuid_generate_v4(),
  code         text not null unique,
  name         text not null,
  description  text not null default '',
  color        text not null default '#2563eb',
  default_days numeric(5,1) check (default_days is null or default_days >= 0),  -- null = unlimited
  prorate      boolean not null default true,   -- pro-rata entitlement in a starter's first year
  paid         boolean not null default true,
  is_active    boolean not null default true,
  sort_order   integer not null default 0
);

create table if not exists public.leave_balances (
  id              uuid primary key default uuid_generate_v4(),
  user_id         uuid not null references public.profiles(id) on delete cascade,
  leave_type_id   uuid not null references public.leave_types(id) on delete cascade,
  year            integer not null check (year between 2000 and 2100),
  entitled_days   numeric(5,1) not null default 0 check (entitled_days >= 0),
  adjustment_days numeric(5,1) not null default 0,
  adjustment_note text,
  updated_by      uuid references public.profiles(id) on delete set null,
  updated_at      timestamptz not null default now(),
  unique (user_id, leave_type_id, year)
);

create table if not exists public.leave_requests (
  id            uuid primary key default uuid_generate_v4(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  leave_type_id uuid not null references public.leave_types(id),
  start_date    date not null,
  end_date      date not null,
  half_day      text not null default 'none' check (half_day in ('none','am','pm')),
  days          numeric(5,1) not null check (days > 0),
  reason        text not null default '',
  status        text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  reviewed_by   uuid references public.profiles(id) on delete set null,
  reviewed_at   timestamptz,
  review_note   text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (end_date >= start_date),
  check (half_day = 'none' or start_date = end_date),
  check (extract(year from start_date) = extract(year from end_date))
);
create index if not exists leave_requests_user_idx   on public.leave_requests (user_id, start_date);
create index if not exists leave_requests_status_idx on public.leave_requests (status, start_date);

drop trigger if exists leave_requests_touch on public.leave_requests;
create trigger leave_requests_touch before update on public.leave_requests
  for each row execute function public.touch_updated_at();

create table if not exists public.public_holidays (
  date   date primary key,
  name   text not null,
  region text not null default 'AU'
);

-- ── RLS ─────────────────────────────────────────────────────────────────────
alter table public.leave_types     enable row level security;
alter table public.leave_balances  enable row level security;
alter table public.leave_requests  enable row level security;
alter table public.public_holidays enable row level security;

-- HR needs to see staff names / details (not client profiles).
create policy "profiles_select_hr" on public.profiles
  for select using (public.is_hr() and role in ('superadmin','pm','employee'));

create policy "leave_types_select" on public.leave_types for select using (public.is_employee());
create policy "leave_types_hr"     on public.leave_types for all using (public.is_hr()) with check (public.is_hr());

create policy "leave_balances_select" on public.leave_balances
  for select using (user_id = auth.uid() or public.is_hr());

create policy "leave_requests_select" on public.leave_requests
  for select using (user_id = auth.uid() or public.is_hr());

create policy "public_holidays_select" on public.public_holidays for select using (public.is_employee());
create policy "public_holidays_hr"     on public.public_holidays for all using (public.is_hr()) with check (public.is_hr());

-- ── Default leave types (Australian NES-style defaults; adjust as needed) ──
insert into public.leave_types (code, name, description, color, default_days, prorate, paid, sort_order) values
  ('annual',        'Annual Leave',             'Paid holidays. 4 weeks per year, pro-rata in your first year.',            '#2563eb', 20,   true,  true,  10),
  ('personal',      'Personal / Carer''s Leave', 'Sick leave or caring for an immediate family or household member.',      '#16a34a', 10,   true,  true,  20),
  ('compassionate', 'Compassionate Leave',      'Bereavement or a life-threatening illness of a family member.',          '#7c3aed',  2,   false, true,  30),
  ('study',         'Study Leave',              'Exams and approved courses related to your role.',                       '#c97a10',  3,   false, true,  40),
  ('unpaid',        'Unpaid Leave',             'Leave without pay, by agreement with your manager and HR.',              '#6b7280', null, false, false, 50)
on conflict (code) do nothing;
