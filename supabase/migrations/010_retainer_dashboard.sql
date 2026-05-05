-- ─────────────────────────────────────────────────────────────────────────────
-- Retainer dashboard widget — adds the columns needed to reproduce iNova's
-- "Retainer Dashboard" Monday overview natively in the portal.
--
-- companies.retainer_hours_annual / retainer_hours_mtd_target are
-- admin-configured per company on the Companies form.
-- projects.act_mtd_hrs / fc_to_come_hrs are written by the Monday sync from
-- the "ACT MTD NUi" + "F/C to come NUi" columns.
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.companies
  add column if not exists retainer_hours_annual     numeric,
  add column if not exists retainer_hours_mtd_target numeric;

alter table public.projects
  add column if not exists act_mtd_hrs    numeric,
  add column if not exists fc_to_come_hrs numeric;
