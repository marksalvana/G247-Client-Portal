-- ─────────────────────────────────────────────────────────────────────────────
-- Add projects.brand to store the Monday "Brands" column value, used by the
-- brand / business unit filter on the Projects tab. Independent of `category`
-- (which still tracks the Monday group title).
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.projects add column if not exists brand text;
create index if not exists projects_brand_idx on public.projects (brand);
