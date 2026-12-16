-- ─────────────────────────────────────────────────────────────────────────────
-- Employee portal + LMS (onboarding trainings with completion tracking)
--
--   1. New `employee` role + employee profile fields
--   2. SECURITY hardening required now that sign-up (Google) is public:
--        • new accounts get their role from app_metadata (settable only by the
--          service role), never from user-controlled user_metadata
--        • users can no longer change their own role / company / email /
--          start date through the REST API (previously `profiles_update_self`
--          allowed any user to set role = 'superadmin' on their own row)
--   3. Employee access: admin invites + self-service access requests
--   4. LMS: courses, lessons, quiz questions, answer keys (admin-only),
--      assignments, lesson progress, quiz attempts
--
-- Progress rows are written only by the server (service role) via the
-- /api/lms/* routes, so employees can't mark trainings complete themselves.
-- ─────────────────────────────────────────────────────────────────────────────

-- ── 1. Roles + profile fields ───────────────────────────────────────────────
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('superadmin','pm','client_admin','client_user','employee'));

alter table public.profiles
  add column if not exists job_title  text,
  add column if not exists department text,
  add column if not exists start_date date,
  add column if not exists avatar_url text;

create or replace function public.initials_of(full_name text)
returns text language sql immutable as $$
  select upper(
    case when coalesce(split_part(trim(full_name), ' ', 2), '') <> ''
      then left(split_part(trim(full_name), ' ', 1), 1) || left(split_part(trim(full_name), ' ', 2), 1)
      else left(trim(full_name), 2)
    end)
$$;

-- ── 2a. Sign-up trigger: role only from app_metadata ────────────────────────
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_role text := coalesce(new.raw_app_meta_data->>'role', 'client_user');
  v_name text := coalesce(
    nullif(trim(new.raw_user_meta_data->>'name'), ''),
    nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
    split_part(new.email, '@', 1));
begin
  if v_role not in ('superadmin','pm','client_admin','client_user','employee') then
    v_role := 'client_user';
  end if;
  insert into public.profiles (id, email, name, role, avatar_initials, avatar_url)
  values (new.id, new.email, v_name, v_role, public.initials_of(v_name),
          nullif(new.raw_user_meta_data->>'avatar_url', ''));
  return new;
end;
$$;

-- ── 2b. Privileged profile columns are admin-only ───────────────────────────
-- Not SECURITY DEFINER on purpose: current_user is the API role of the caller
-- ('authenticated' for signed-in users, 'service_role' for server code).
create or replace function public.protect_profile_columns()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') and not coalesce(public.is_superadmin(), false) then
    if new.role       is distinct from old.role
    or new.company_id is distinct from old.company_id
    or new.email      is distinct from old.email
    or new.start_date is distinct from old.start_date then
      raise exception 'Only an administrator can change role, company, email or start date'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_columns on public.profiles;
create trigger protect_profile_columns
  before update on public.profiles
  for each row execute function public.protect_profile_columns();

-- Employees (incl. PMs + superadmins, who are staff too)
create or replace function public.is_employee()
returns boolean language sql security definer stable set search_path = public as $$
  select coalesce((select role in ('superadmin','pm','employee') from public.profiles where id = auth.uid()), false)
$$;

-- ── 3. Employee access: invites + requests ──────────────────────────────────
create table if not exists public.employee_invites (
  id               uuid primary key default uuid_generate_v4(),
  email            text not null,
  full_name        text,
  job_title        text,
  department       text,
  start_date       date,
  invited_by       uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now(),
  accepted_at      timestamptz,
  accepted_user_id uuid references public.profiles(id) on delete set null
);
create unique index if not exists employee_invites_email_key on public.employee_invites (lower(email));

create table if not exists public.employee_access_requests (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid not null unique references public.profiles(id) on delete cascade,
  status      text not null default 'pending' check (status in ('pending','approved','declined')),
  message     text,
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  uuid references public.profiles(id) on delete set null
);

alter table public.employee_invites         enable row level security;
alter table public.employee_access_requests enable row level security;

create policy "employee_invites_admin" on public.employee_invites
  for all using (public.is_superadmin()) with check (public.is_superadmin());

create policy "access_requests_select" on public.employee_access_requests
  for select using (user_id = auth.uid() or public.is_superadmin());
create policy "access_requests_admin" on public.employee_access_requests
  for all using (public.is_superadmin()) with check (public.is_superadmin());

-- ── 4. LMS ──────────────────────────────────────────────────────────────────
create table if not exists public.courses (
  id                       uuid primary key default uuid_generate_v4(),
  title                    text not null,
  description              text not null default '',
  category                 text not null default 'General',
  estimated_minutes        integer not null default 15 check (estimated_minutes >= 0),
  required_for_onboarding  boolean not null default false,
  due_days                 integer not null default 14 check (due_days >= 0),
  requires_acknowledgement boolean not null default false,
  acknowledgement_text     text,
  pass_score               integer not null default 80 check (pass_score between 0 and 100),
  is_published             boolean not null default false,
  sort_order               integer not null default 0,
  created_by               uuid references public.profiles(id) on delete set null,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);

create table if not exists public.lessons (
  id                uuid primary key default uuid_generate_v4(),
  course_id         uuid not null references public.courses(id) on delete cascade,
  title             text not null,
  content_type      text not null default 'text' check (content_type in ('text','video','link')),
  body              text not null default '',
  url               text,
  estimated_minutes integer not null default 5 check (estimated_minutes >= 0),
  sort_order        integer not null default 0,
  created_at        timestamptz not null default now()
);
create index if not exists lessons_course_idx on public.lessons (course_id, sort_order);

create table if not exists public.quiz_questions (
  id         uuid primary key default uuid_generate_v4(),
  course_id  uuid not null references public.courses(id) on delete cascade,
  question   text not null,
  options    jsonb not null default '[]'::jsonb,   -- array of answer strings
  sort_order integer not null default 0
);
create index if not exists quiz_questions_course_idx on public.quiz_questions (course_id, sort_order);

-- Kept out of quiz_questions so employees can read questions without answers.
create table if not exists public.quiz_answer_keys (
  question_id   uuid primary key references public.quiz_questions(id) on delete cascade,
  correct_index integer not null check (correct_index >= 0)
);

create table if not exists public.course_assignments (
  id               uuid primary key default uuid_generate_v4(),
  course_id        uuid not null references public.courses(id) on delete cascade,
  user_id          uuid not null references public.profiles(id) on delete cascade,
  assigned_by      uuid references public.profiles(id) on delete set null,
  assigned_at      timestamptz not null default now(),
  due_date         date,
  status           text not null default 'assigned' check (status in ('assigned','in_progress','completed')),
  progress_percent integer not null default 0 check (progress_percent between 0 and 100),
  started_at       timestamptz,
  completed_at     timestamptz,
  acknowledged_at  timestamptz,
  best_score       integer,
  unique (course_id, user_id)
);
create index if not exists course_assignments_user_idx on public.course_assignments (user_id);

create table if not exists public.lesson_progress (
  user_id      uuid not null references public.profiles(id) on delete cascade,
  lesson_id    uuid not null references public.lessons(id) on delete cascade,
  course_id    uuid not null references public.courses(id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
create index if not exists lesson_progress_course_idx on public.lesson_progress (user_id, course_id);

create table if not exists public.quiz_attempts (
  id         uuid primary key default uuid_generate_v4(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  course_id  uuid not null references public.courses(id) on delete cascade,
  answers    jsonb not null default '{}'::jsonb,
  score      integer not null,
  passed     boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists quiz_attempts_user_course_idx on public.quiz_attempts (user_id, course_id, created_at);

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
drop trigger if exists courses_touch on public.courses;
create trigger courses_touch before update on public.courses
  for each row execute function public.touch_updated_at();

alter table public.courses            enable row level security;
alter table public.lessons            enable row level security;
alter table public.quiz_questions     enable row level security;
alter table public.quiz_answer_keys   enable row level security;
alter table public.course_assignments enable row level security;
alter table public.lesson_progress    enable row level security;
alter table public.quiz_attempts      enable row level security;

-- Content: employees read published courses; superadmins manage everything.
create policy "courses_select" on public.courses
  for select using (public.is_superadmin() or (is_published and public.is_employee()));
create policy "courses_admin" on public.courses
  for all using (public.is_superadmin()) with check (public.is_superadmin());

create policy "lessons_select" on public.lessons
  for select using (public.is_superadmin() or (public.is_employee() and exists (
    select 1 from public.courses c where c.id = lessons.course_id and c.is_published)));
create policy "lessons_admin" on public.lessons
  for all using (public.is_superadmin()) with check (public.is_superadmin());

create policy "quiz_questions_select" on public.quiz_questions
  for select using (public.is_superadmin() or (public.is_employee() and exists (
    select 1 from public.courses c where c.id = quiz_questions.course_id and c.is_published)));
create policy "quiz_questions_admin" on public.quiz_questions
  for all using (public.is_superadmin()) with check (public.is_superadmin());

create policy "quiz_answer_keys_admin" on public.quiz_answer_keys
  for all using (public.is_superadmin()) with check (public.is_superadmin());

-- Tracking: employees read their own rows; writes happen server-side.
create policy "assignments_select" on public.course_assignments
  for select using (user_id = auth.uid() or public.is_superadmin());
create policy "assignments_admin" on public.course_assignments
  for all using (public.is_superadmin()) with check (public.is_superadmin());

create policy "lesson_progress_select" on public.lesson_progress
  for select using (user_id = auth.uid() or public.is_superadmin());
create policy "lesson_progress_admin" on public.lesson_progress
  for all using (public.is_superadmin()) with check (public.is_superadmin());

create policy "quiz_attempts_select" on public.quiz_attempts
  for select using (user_id = auth.uid() or public.is_superadmin());
create policy "quiz_attempts_admin" on public.quiz_attempts
  for all using (public.is_superadmin()) with check (public.is_superadmin());
