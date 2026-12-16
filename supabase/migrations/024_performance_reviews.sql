-- ─────────────────────────────────────────────────────────────────────────────
-- Performance evaluations (HR records → employee sees and acknowledges)
--
--   • performance_reviews — one evaluation of one employee for a period:
--       type, period, review date, reviewer, overall rating (1–5), ratings per
--       competency (jsonb), summary / strengths / improvements / goals.
--   • Workflow: draft (HR only) → shared (visible to the employee) →
--     acknowledged by the employee (optional comment). HR can return a shared
--     review to draft until it's acknowledged; after that it's locked.
--
-- Visibility (RLS, and again in the API):
--   • Employees read their OWN reviews, and only once shared.
--   • HR (is_hr()) reads everyone's reviews except their own (so HR can't see
--     or write their own review while it's a draft).
-- Writes go through /api/hr/performance (HR) and /api/performance/[id]/acknowledge
-- (employee), with the service role, after validation. Users only get SELECT.
-- Reviews are part of the employee's record: deleting the employee deletes them.
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.performance_reviews (
  id               uuid primary key default uuid_generate_v4(),
  employee_id      uuid not null references public.profiles(id) on delete cascade,
  review_type      text not null,
  period_start     date not null,
  period_end       date not null,
  review_date      date not null,
  reviewer_id      uuid references public.profiles(id) on delete set null,
  reviewer_name    text not null,                          -- snapshot (employees can't read other profiles)
  overall_rating   smallint,
  ratings          jsonb not null default '{}'::jsonb,     -- { competency: 1..5 }
  summary          text,
  strengths        text,
  improvements     text,
  goals            text,
  status           text not null default 'draft',
  shared_at        timestamptz,
  shared_by        uuid references public.profiles(id) on delete set null,
  acknowledged_at  timestamptz,
  employee_comment text,
  created_by       uuid references public.profiles(id) on delete set null,
  updated_by       uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint performance_reviews_type_check   check (review_type in ('probation','quarterly','mid_year','annual','ad_hoc')),
  constraint performance_reviews_status_check check (status in ('draft','shared')),
  constraint performance_reviews_period_check check (period_end >= period_start),
  constraint performance_reviews_rating_check check (overall_rating is null or overall_rating between 1 and 5),
  constraint performance_reviews_ratings_obj  check (jsonb_typeof(ratings) = 'object'),
  constraint performance_reviews_not_self     check (reviewer_id is null or reviewer_id <> employee_id),
  -- A shared review is complete; only shared reviews can be acknowledged.
  constraint performance_reviews_share_check  check (status = 'draft' or (overall_rating is not null and coalesce(btrim(summary), '') <> '' and shared_at is not null)),
  constraint performance_reviews_ack_check    check (acknowledged_at is null or status = 'shared')
);
create index if not exists performance_reviews_employee_idx on public.performance_reviews (employee_id, review_date desc);
create index if not exists performance_reviews_status_idx   on public.performance_reviews (status);

drop trigger if exists performance_reviews_touch on public.performance_reviews;
create trigger performance_reviews_touch before update on public.performance_reviews
  for each row execute function public.touch_updated_at();

alter table public.performance_reviews enable row level security;

drop policy if exists "performance_reviews_select" on public.performance_reviews;
create policy "performance_reviews_select" on public.performance_reviews
  for select using (
    (employee_id = auth.uid() and status = 'shared')
    or (public.is_hr() and employee_id <> auth.uid())
  );
-- No insert / update / delete policies: writes go through the API routes.
