-- ─────────────────────────────────────────────────────────────────────────────
-- Employee records (HR)
--
--   • Employment fields on profiles: phone, location, employment type,
--     manager, end date, employee status (active / inactive).
--   • Inactive (offboarded) staff lose Employee Portal data access
--     (is_employee / is_hr require an active status); the app also bans
--     their sign-in.
--   • HR-managed columns can only be changed by a superadmin or the server
--     (service role, via the /api/hr/* routes which enforce HR permissions).
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.profiles
  add column if not exists phone           text,
  add column if not exists location        text,
  add column if not exists employment_type text not null default 'full_time',
  add column if not exists manager_id      uuid references public.profiles(id) on delete set null,
  add column if not exists end_date        date,
  add column if not exists employee_status text not null default 'active';

alter table public.profiles drop constraint if exists profiles_employment_type_check;
alter table public.profiles add constraint profiles_employment_type_check
  check (employment_type in ('full_time','part_time','casual','contractor'));
alter table public.profiles drop constraint if exists profiles_employee_status_check;
alter table public.profiles add constraint profiles_employee_status_check
  check (employee_status in ('active','inactive'));
alter table public.profiles drop constraint if exists profiles_manager_not_self;
alter table public.profiles add constraint profiles_manager_not_self check (manager_id is null or manager_id <> id);

create index if not exists profiles_manager_idx on public.profiles (manager_id);

-- Users may edit only their name / phone / location / avatar themselves.
create or replace function public.protect_profile_columns()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') and not coalesce(public.is_superadmin(), false) then
    if new.role            is distinct from old.role
    or new.company_id      is distinct from old.company_id
    or new.email           is distinct from old.email
    or new.start_date      is distinct from old.start_date
    or new.is_hr           is distinct from old.is_hr
    or new.job_title       is distinct from old.job_title
    or new.department      is distinct from old.department
    or new.employment_type is distinct from old.employment_type
    or new.manager_id      is distinct from old.manager_id
    or new.end_date        is distinct from old.end_date
    or new.employee_status is distinct from old.employee_status then
      raise exception 'Only HR or an administrator can change employment details, role or access'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

-- Offboarded staff no longer count as employees / HR.
create or replace function public.is_employee()
returns boolean language sql security definer stable set search_path = public as $$
  select coalesce((select role in ('superadmin','pm','employee') and employee_status = 'active'
                   from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.is_hr()
returns boolean language sql security definer stable set search_path = public as $$
  select coalesce((select employee_status = 'active'
                          and (role = 'superadmin' or (is_hr and role in ('pm','employee')))
                   from public.profiles where id = auth.uid()), false)
$$;
