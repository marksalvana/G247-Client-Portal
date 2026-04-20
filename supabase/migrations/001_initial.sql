-- ─────────────────────────────────────────────────────────────────────────────
-- G247 Client Portal — Initial Schema
-- ─────────────────────────────────────────────────────────────────────────────

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- ── Profiles ──────────────────────────────────────────────────────────────────
create table public.profiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  email          text not null,
  name           text not null,
  role           text not null check (role in ('superadmin','pm','client_admin','client_user')),
  company_id     uuid,
  avatar_initials text not null default '',
  created_at     timestamptz default now()
);

-- ── Companies ─────────────────────────────────────────────────────────────────
create table public.companies (
  id               uuid primary key default uuid_generate_v4(),
  name             text not null,
  industry         text not null default '',
  status           text not null default 'active' check (status in ('active','inactive')),
  logo             text not null default '',
  monday_board_id  text,
  created_at       timestamptz default now()
);

-- Add FK from profiles → companies
alter table public.profiles
  add constraint profiles_company_id_fkey
  foreign key (company_id) references public.companies(id) on delete set null;

-- ── Company ↔ PM junction ─────────────────────────────────────────────────────
create table public.company_pms (
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  primary key (company_id, user_id)
);

-- ── Sites (BugHerd) ───────────────────────────────────────────────────────────
create table public.sites (
  id           uuid primary key default uuid_generate_v4(),
  company_id   uuid not null references public.companies(id) on delete cascade,
  name         text not null,
  url          text not null,
  bugherd_url  text not null default '',
  bugherd_key  text,
  created_at   timestamptz default now()
);

-- ── Projects ──────────────────────────────────────────────────────────────────
create table public.projects (
  id               uuid primary key default uuid_generate_v4(),
  company_id       uuid not null references public.companies(id) on delete cascade,
  pm_id            uuid references public.profiles(id) on delete set null,
  name             text not null,
  status           text not null default 'In Progress'
                     check (status in ('In Progress','In Review','Awaiting Feedback','Completed','Not Started')),
  category         text not null default '',
  priority         text not null default 'Medium' check (priority in ('High','Medium','Low')),
  progress         integer not null default 0 check (progress >= 0 and progress <= 100),
  due_date         date,
  start_date       date,
  description      text not null default '',
  monday_item_id   text,
  created_at       timestamptz default now()
);

-- ── Tasks ─────────────────────────────────────────────────────────────────────
create table public.tasks (
  id           uuid primary key default uuid_generate_v4(),
  project_id   uuid not null references public.projects(id) on delete cascade,
  name         text not null,
  status       text not null default 'Not Started'
                 check (status in ('Done','In Progress','Not Started','Awaiting Feedback','In Review')),
  due_date     date,
  assignee_id  uuid references public.profiles(id) on delete set null,
  sort_order   integer not null default 0,
  created_at   timestamptz default now()
);

-- ── Task Comments ─────────────────────────────────────────────────────────────
create table public.task_comments (
  id         uuid primary key default uuid_generate_v4(),
  task_id    uuid not null references public.tasks(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  text       text not null,
  created_at timestamptz default now()
);

-- ── Requests ─────────────────────────────────────────────────────────────────
create table public.requests (
  id          uuid primary key default uuid_generate_v4(),
  company_id  uuid not null references public.companies(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  type        text not null check (type in ('new_project','website_change','email_brief','fast_track')),
  title       text not null,
  description text not null default '',
  priority    text not null default 'Medium' check (priority in ('High','Medium','Low')),
  status      text not null default 'Pending Review'
                check (status in ('Pending Review','Under Review','In Progress','Completed')),
  due_date    date,
  category    text,
  created_at  timestamptz default now()
);

-- ── Quotes ────────────────────────────────────────────────────────────────────
create table public.quotes (
  id           uuid primary key default uuid_generate_v4(),
  company_id   uuid not null references public.companies(id) on delete cascade,
  title        text not null,
  amount       numeric(12,2) not null default 0,
  status       text not null default 'Awaiting Approval'
                 check (status in ('Awaiting Approval','Approved','Declined')),
  issued_date  date not null default current_date,
  expires_date date,
  created_at   timestamptz default now()
);

-- ── Quote Items ───────────────────────────────────────────────────────────────
create table public.quote_items (
  id          uuid primary key default uuid_generate_v4(),
  quote_id    uuid not null references public.quotes(id) on delete cascade,
  description text not null,
  qty         integer not null default 1,
  rate        numeric(12,2) not null default 0
);

-- ── Approvals ────────────────────────────────────────────────────────────────
create table public.approvals (
  id          uuid primary key default uuid_generate_v4(),
  company_id  uuid not null references public.companies(id) on delete cascade,
  project_id  uuid references public.projects(id) on delete set null,
  site_id     uuid references public.sites(id) on delete set null,
  title       text not null,
  type        text not null check (type in ('Design Approval','Website Approval')),
  status      text not null default 'Pending'
                check (status in ('Pending','Approved','Changes Requested')),
  created_at  timestamptz default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Row Level Security
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.profiles     enable row level security;
alter table public.companies    enable row level security;
alter table public.company_pms  enable row level security;
alter table public.sites        enable row level security;
alter table public.projects     enable row level security;
alter table public.tasks        enable row level security;
alter table public.task_comments enable row level security;
alter table public.requests     enable row level security;
alter table public.quotes       enable row level security;
alter table public.quote_items  enable row level security;
alter table public.approvals    enable row level security;

-- Helper: get current user's role
create or replace function public.current_user_role()
returns text language sql security definer stable as $$
  select role from public.profiles where id = auth.uid()
$$;

-- Helper: get current user's company_id
create or replace function public.current_user_company()
returns uuid language sql security definer stable as $$
  select company_id from public.profiles where id = auth.uid()
$$;

-- Helper: is superadmin?
create or replace function public.is_superadmin()
returns boolean language sql security definer stable as $$
  select (role = 'superadmin') from public.profiles where id = auth.uid()
$$;

-- Helper: is pm?
create or replace function public.is_pm()
returns boolean language sql security definer stable as $$
  select (role = 'pm') from public.profiles where id = auth.uid()
$$;

-- ── Profiles policies ─────────────────────────────────────────────────────────
create policy "profiles_select" on public.profiles
  for select using (
    auth.uid() = id or public.is_superadmin() or public.is_pm()
  );

create policy "profiles_insert_superadmin" on public.profiles
  for insert with check (public.is_superadmin());

create policy "profiles_update_self" on public.profiles
  for update using (auth.uid() = id or public.is_superadmin());

-- ── Companies policies ────────────────────────────────────────────────────────
create policy "companies_select" on public.companies
  for select using (
    public.is_superadmin() or public.is_pm() or
    id = public.current_user_company()
  );

create policy "companies_insert" on public.companies
  for insert with check (public.is_superadmin());

create policy "companies_update" on public.companies
  for update using (public.is_superadmin());

-- ── company_pms policies ─────────────────────────────────────────────────────
create policy "company_pms_select" on public.company_pms
  for select using (public.is_superadmin() or public.is_pm());

create policy "company_pms_manage" on public.company_pms
  for all using (public.is_superadmin());

-- ── Sites policies ────────────────────────────────────────────────────────────
create policy "sites_select" on public.sites
  for select using (
    public.is_superadmin() or public.is_pm() or
    company_id = public.current_user_company()
  );

create policy "sites_manage" on public.sites
  for all using (public.is_superadmin());

-- ── Projects policies ─────────────────────────────────────────────────────────
create policy "projects_select" on public.projects
  for select using (
    public.is_superadmin() or
    pm_id = auth.uid() or
    company_id = public.current_user_company() or
    exists (select 1 from public.company_pms where company_id = projects.company_id and user_id = auth.uid())
  );

create policy "projects_insert" on public.projects
  for insert with check (public.is_superadmin() or public.is_pm());

create policy "projects_update" on public.projects
  for update using (public.is_superadmin() or pm_id = auth.uid());

-- ── Tasks policies ────────────────────────────────────────────────────────────
create policy "tasks_select" on public.tasks
  for select using (
    exists (
      select 1 from public.projects p
      where p.id = tasks.project_id and (
        public.is_superadmin() or p.pm_id = auth.uid() or
        p.company_id = public.current_user_company() or
        exists (select 1 from public.company_pms cp where cp.company_id = p.company_id and cp.user_id = auth.uid())
      )
    )
  );

create policy "tasks_manage" on public.tasks
  for all using (
    exists (
      select 1 from public.projects p
      where p.id = tasks.project_id and (public.is_superadmin() or p.pm_id = auth.uid())
    )
  );

-- ── Task comments policies ────────────────────────────────────────────────────
create policy "task_comments_select" on public.task_comments
  for select using (
    exists (
      select 1 from public.tasks t
      join public.projects p on p.id = t.project_id
      where t.id = task_comments.task_id and (
        public.is_superadmin() or p.pm_id = auth.uid() or
        p.company_id = public.current_user_company() or
        exists (select 1 from public.company_pms cp where cp.company_id = p.company_id and cp.user_id = auth.uid())
      )
    )
  );

create policy "task_comments_insert" on public.task_comments
  for insert with check (
    auth.uid() = user_id and
    exists (
      select 1 from public.tasks t
      join public.projects p on p.id = t.project_id
      where t.id = task_id and (
        public.is_superadmin() or p.pm_id = auth.uid() or
        p.company_id = public.current_user_company() or
        exists (select 1 from public.company_pms cp where cp.company_id = p.company_id and cp.user_id = auth.uid())
      )
    )
  );

-- ── Requests policies ─────────────────────────────────────────────────────────
create policy "requests_select" on public.requests
  for select using (
    public.is_superadmin() or public.is_pm() or
    company_id = public.current_user_company()
  );

create policy "requests_insert" on public.requests
  for insert with check (
    auth.uid() = user_id and
    company_id = public.current_user_company()
  );

create policy "requests_update" on public.requests
  for update using (public.is_superadmin() or public.is_pm());

-- ── Quotes policies ───────────────────────────────────────────────────────────
create policy "quotes_select" on public.quotes
  for select using (
    public.is_superadmin() or public.is_pm() or
    company_id = public.current_user_company()
  );

create policy "quotes_manage" on public.quotes
  for all using (public.is_superadmin() or public.is_pm());

create policy "quotes_approve" on public.quotes
  for update using (
    company_id = public.current_user_company() and
    current_user_role() in ('client_admin','client_user')
  );

-- ── Quote items policies ──────────────────────────────────────────────────────
create policy "quote_items_select" on public.quote_items
  for select using (
    exists (
      select 1 from public.quotes q where q.id = quote_items.quote_id and (
        public.is_superadmin() or public.is_pm() or
        q.company_id = public.current_user_company()
      )
    )
  );

create policy "quote_items_manage" on public.quote_items
  for all using (public.is_superadmin() or public.is_pm());

-- ── Approvals policies ────────────────────────────────────────────────────────
create policy "approvals_select" on public.approvals
  for select using (
    public.is_superadmin() or public.is_pm() or
    company_id = public.current_user_company()
  );

create policy "approvals_manage" on public.approvals
  for all using (public.is_superadmin() or public.is_pm());

create policy "approvals_update_client" on public.approvals
  for update using (
    company_id = public.current_user_company() and
    current_user_role() in ('client_admin','client_user')
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- Auto-create profile on user signup
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id, email, name, role, avatar_initials)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email,'@',1)),
    coalesce(new.raw_user_meta_data->>'role', 'client_user'),
    upper(left(coalesce(new.raw_user_meta_data->>'name', new.email), 2))
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─────────────────────────────────────────────────────────────────────────────
-- Indexes
-- ─────────────────────────────────────────────────────────────────────────────
create index projects_company_id_idx on public.projects(company_id);
create index projects_pm_id_idx      on public.projects(pm_id);
create index tasks_project_id_idx    on public.tasks(project_id);
create index task_comments_task_id_idx on public.task_comments(task_id);
create index requests_company_id_idx on public.requests(company_id);
create index quotes_company_id_idx   on public.quotes(company_id);
create index approvals_company_id_idx on public.approvals(company_id);
create index sites_company_id_idx    on public.sites(company_id);
