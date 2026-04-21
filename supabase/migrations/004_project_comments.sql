-- ─────────────────────────────────────────────────────────────────────────────
-- Project-level comments
--
-- Enables clients to leave feedback on "For Approval" (on-hold) tickets.
-- Visibility + write access mirrors the existing task_comments policies:
-- superadmin, the project's PM, members of the project's company, and any
-- PM assigned to that company via company_pms.
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.project_comments (
  id         uuid primary key default uuid_generate_v4(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  text       text not null,
  created_at timestamptz default now()
);

create index if not exists project_comments_project_id_idx
  on public.project_comments(project_id, created_at);

alter table public.project_comments enable row level security;

create policy "project_comments_select" on public.project_comments
  for select using (
    exists (
      select 1 from public.projects p
      where p.id = project_comments.project_id and (
        public.is_superadmin() or p.pm_id = auth.uid() or
        p.company_id = public.current_user_company() or
        exists (select 1 from public.company_pms cp where cp.company_id = p.company_id and cp.user_id = auth.uid())
      )
    )
  );

create policy "project_comments_insert" on public.project_comments
  for insert with check (
    auth.uid() = user_id and
    exists (
      select 1 from public.projects p
      where p.id = project_id and (
        public.is_superadmin() or p.pm_id = auth.uid() or
        p.company_id = public.current_user_company() or
        exists (select 1 from public.company_pms cp where cp.company_id = p.company_id and cp.user_id = auth.uid())
      )
    )
  );
