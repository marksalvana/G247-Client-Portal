-- ─────────────────────────────────────────────────────────────────────────────
-- G247 Client Portal — Monday.com sync schema + pg_cron schedule
-- ─────────────────────────────────────────────────────────────────────────────

-- Drop status CHECK constraints — we store raw Monday labels now
alter table public.projects drop constraint if exists projects_status_check;
alter table public.tasks    drop constraint if exists tasks_status_check;

-- Add Monday linkage + freshness columns
alter table public.projects add column if not exists last_synced_at timestamptz;
alter table public.projects add column if not exists monday_state  text;

alter table public.tasks add column if not exists monday_subitem_id text;
alter table public.tasks add column if not exists last_synced_at    timestamptz;
alter table public.tasks add column if not exists monday_state      text;

-- Unique indexes for upsert-by-monday-id
create unique index if not exists projects_monday_item_id_idx
  on public.projects(monday_item_id) where monday_item_id is not null;

create unique index if not exists tasks_monday_subitem_id_idx
  on public.tasks(monday_subitem_id) where monday_subitem_id is not null;

-- ─────────────────────────────────────────────────────────────────────────────
-- pg_cron schedule (every 10 min)
--
-- Before running this block:
--   1. Replace <VERCEL_DOMAIN> with your deployed domain (e.g. g247-portal.vercel.app)
--   2. Replace <CRON_SECRET> with the same value set in Vercel env vars
-- ─────────────────────────────────────────────────────────────────────────────

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Remove any previous schedule with the same name (idempotent)
select cron.unschedule('monday-sync') where exists (
  select 1 from cron.job where jobname = 'monday-sync'
);

select cron.schedule(
  'monday-sync',
  '*/10 * * * *',
  $$
  select net.http_post(
    url := 'https://g247-client-portal.vercel.app/api/sync/monday',
    headers := jsonb_build_object(
      'Authorization', 'Bearer 71e03f2f9d224deabb9dc9121f1bbf566d71d44d019e7930cbc096b5aff81b3d',
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb
  );
  $$
);
