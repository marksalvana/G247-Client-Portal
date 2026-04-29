-- ─────────────────────────────────────────────────────────────────────────────
-- New Request form: drop the limited type check + add fast_track flag.
-- Fast Track is now a boolean toggle on the request rather than a separate
-- request type, and the type column accepts the full iNova request catalog
-- (cat_ads, sales_aids, edms, …) — see src/lib/request-types.ts.
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.requests
  drop constraint if exists requests_type_check;

alter table public.requests
  add column if not exists fast_track boolean not null default false;
