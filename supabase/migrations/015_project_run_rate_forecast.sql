-- ─────────────────────────────────────────────────────────────────────────────
-- Per-project run-rate forecast — sourced from the Monday "Run-rate forecast F"
-- formula column (id `formula_mm1znk9a` on the v3i / LIVE boards). Summed
-- across a company's active projects to populate the "Est. Retainer hrs by
-- Month" tile on the retainer dashboard.
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.projects
  add column if not exists run_rate_forecast numeric;
