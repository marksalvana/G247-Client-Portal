-- ─────────────────────────────────────────────────────────────────────────────
-- Country per employee + public holidays per country
--
--   • profiles.country_code        — ISO 3166-1 alpha-2 (e.g. 'AU', 'PH'). Set
--                                    by HR. Decides which public holidays are
--                                    excluded when the employee's leave days
--                                    are counted. NULL = not set (no public
--                                    holidays are excluded).
--   • public_holidays.country_code — each holiday belongs to one country. The
--                                    primary key becomes (country_code, date),
--                                    so two countries can share a date.
--   • public_holidays.region       — superseded by country_code. It's kept
--                                    for existing rows but no longer required.
--
-- Existing data keeps working as before: every existing holiday gets the
-- country from its region ('AU' by default), and existing staff get the
-- country those holidays are in. Only HR / admins can change an employee's
-- country (protect_profile_columns), because it changes their leave counts.
-- ─────────────────────────────────────────────────────────────────────────────

-- ── Employees ───────────────────────────────────────────────────────────────
alter table public.profiles add column if not exists country_code text;
alter table public.profiles drop constraint if exists profiles_country_code_check;
alter table public.profiles add constraint profiles_country_code_check
  check (country_code is null or country_code ~ '^[A-Z]{2}$');
create index if not exists profiles_country_idx on public.profiles (country_code);

-- ── Public holidays ─────────────────────────────────────────────────────────
alter table public.public_holidays add column if not exists country_code text;
update public.public_holidays
   set country_code = case when upper(trim(region)) ~ '^[A-Z]{2}$' then upper(trim(region)) else 'AU' end
 where country_code is null;
alter table public.public_holidays alter column country_code set not null;
alter table public.public_holidays drop constraint if exists public_holidays_country_code_check;
alter table public.public_holidays add constraint public_holidays_country_code_check
  check (country_code ~ '^[A-Z]{2}$');
alter table public.public_holidays drop constraint if exists public_holidays_name_check;
alter table public.public_holidays add constraint public_holidays_name_check
  check (length(trim(name)) between 1 and 100) not valid;   -- new / edited rows only

alter table public.public_holidays drop constraint if exists public_holidays_pkey;
alter table public.public_holidays add primary key (country_code, date);
create index if not exists public_holidays_date_idx on public.public_holidays (date);

alter table public.public_holidays alter column region drop not null;
alter table public.public_holidays alter column region drop default;

-- Existing staff → the country the existing holidays are in (the most common
-- one), so their leave counts don't change. Nothing to do without holidays.
update public.profiles
   set country_code = (select country_code from public.public_holidays
                        group by country_code order by count(*) desc, country_code limit 1)
 where country_code is null
   and role in ('superadmin', 'pm', 'employee')
   and exists (select 1 from public.public_holidays);

-- ── Column guard: users can't change their own country ─────────────────────
-- Same as migration 019, plus country_code.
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
    or new.employee_status is distinct from old.employee_status
    or new.country_code    is distinct from old.country_code then
      raise exception 'Only HR or an administrator can change employment details, role or access'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
