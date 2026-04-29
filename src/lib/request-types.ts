// iNova Pharmaceuticals — request-type catalog.
// All durations are in working days (w.d.). See docs/request-timelines.md
// for the source of truth and the rules around Fast Track / amends.

export type RequestGroup = 'Inside Retainer' | 'Outside Retainer' | 'Special'

export type RequestType = {
  id: string
  label: string
  group: RequestGroup
  initialBuild: { standard: number; fastTrack: number }
  amendCycles: number
  approval: { standard: number; fastTrack: number } | null
  amendsBuild: { standard: number; fastTrack: number }
  formalApproval: number | null
  overall: { standard: number; fastTrack: number }
}

export const REQUEST_TYPE_CATALOG: RequestType[] = [
  // ── Inside retainer ─────────────────────────────────────────────────────
  { id: 'cat_ads',                    label: 'Cat Ads',                       group: 'Inside Retainer',
    initialBuild: { standard: 5,  fastTrack: 2 }, amendCycles: 2,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: 2,
    overall: { standard: 22, fastTrack: 7 } },
  { id: 'cat_ads_cwh',                label: 'Cat Ads (CWH)',                 group: 'Inside Retainer',
    initialBuild: { standard: 3,  fastTrack: 1 }, amendCycles: 1,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: 2,
    overall: { standard: 14, fastTrack: 4 } },
  { id: 'sales_aids',                 label: 'Sales aids',                    group: 'Inside Retainer',
    initialBuild: { standard: 10, fastTrack: 4 }, amendCycles: 3,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: 2,
    overall: { standard: 33, fastTrack: 11 } },
  { id: 'deal_sheets',                label: 'Deal sheets',                   group: 'Inside Retainer',
    initialBuild: { standard: 5,  fastTrack: 1 }, amendCycles: 2,
    approval: null, amendsBuild: { standard: 1, fastTrack: 1 }, formalApproval: 2,
    overall: { standard: 8,  fastTrack: 3 } },
  { id: 'approved_emails',            label: 'Approved emails',               group: 'Inside Retainer',
    initialBuild: { standard: 10, fastTrack: 5 }, amendCycles: 3,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: 2,
    overall: { standard: 33, fastTrack: 12 } },
  { id: 'edms',                       label: 'EDMs',                          group: 'Inside Retainer',
    initialBuild: { standard: 10, fastTrack: 7 }, amendCycles: 3,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: 2,
    overall: { standard: 33, fastTrack: 14 } },
  { id: 'cwh_digital_assets',         label: 'CWH Digital assets',            group: 'Inside Retainer',
    initialBuild: { standard: 10, fastTrack: 7 }, amendCycles: 4,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: 2,
    overall: { standard: 39, fastTrack: 16 } },
  { id: 'grocery_digital_assets',     label: 'Grocery Digital assets',        group: 'Inside Retainer',
    initialBuild: { standard: 7,  fastTrack: 3 }, amendCycles: 2,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: 2,
    overall: { standard: 24, fastTrack: 8 } },
  { id: 'pos_new',                    label: 'Point of sale — new/redesign',  group: 'Inside Retainer',
    initialBuild: { standard: 10, fastTrack: 5 }, amendCycles: 4,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: 2,
    overall: { standard: 39, fastTrack: 14 } },
  { id: 'pos_adjustments',            label: 'Point of sale — adjustments',   group: 'Inside Retainer',
    initialBuild: { standard: 5,  fastTrack: 2 }, amendCycles: 2,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: 2,
    overall: { standard: 22, fastTrack: 7 } },
  { id: 'powerpoint',                 label: 'PowerPoint',                    group: 'Inside Retainer',
    initialBuild: { standard: 15, fastTrack: 8 }, amendCycles: 4,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: 2,
    overall: { standard: 44, fastTrack: 17 } },
  { id: 'social_media',               label: 'Social Media Posts',            group: 'Inside Retainer',
    initialBuild: { standard: 12, fastTrack: 4 }, amendCycles: 3,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: 2,
    overall: { standard: 35, fastTrack: 11 } },
  { id: 'key_visuals',                label: 'Key Visuals',                   group: 'Inside Retainer',
    initialBuild: { standard: 20, fastTrack: 10 }, amendCycles: 5,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 4, fastTrack: 4 }, formalApproval: 2,
    overall: { standard: 65, fastTrack: 21 } },
  { id: 'product_renders',            label: 'Product renders',               group: 'Inside Retainer',
    initialBuild: { standard: 1,  fastTrack: 2 }, amendCycles: 1,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: 2,
    overall: { standard: 12, fastTrack: 5 } },
  { id: 'complex_changes',            label: 'Complex changes',               group: 'Inside Retainer',
    initialBuild: { standard: 5,  fastTrack: 2 }, amendCycles: 3,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 4, fastTrack: 4 }, formalApproval: 2,
    overall: { standard: 34, fastTrack: 9 } },
  { id: 'simple_changes',             label: 'Simple changes',                group: 'Inside Retainer',
    initialBuild: { standard: 2,  fastTrack: 1 }, amendCycles: 1,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: 2,
    overall: { standard: 13, fastTrack: 4 } },

  // ── Outside retainer ────────────────────────────────────────────────────
  { id: 'videos',                     label: 'Videos',                        group: 'Outside Retainer',
    initialBuild: { standard: 10, fastTrack: 5 }, amendCycles: 3,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 4, fastTrack: 4 }, formalApproval: null,
    overall: { standard: 39, fastTrack: 12 } },
  { id: 'website_multi',              label: 'Website (Multi page)',          group: 'Outside Retainer',
    initialBuild: { standard: 25, fastTrack: 10 }, amendCycles: 5,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 4, fastTrack: 4 }, formalApproval: null,
    overall: { standard: 70, fastTrack: 21 } },
  { id: 'website_microsite',          label: 'Website (Microsite)',           group: 'Outside Retainer',
    initialBuild: { standard: 15, fastTrack: 10 }, amendCycles: 3,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 4, fastTrack: 4 }, formalApproval: null,
    overall: { standard: 44, fastTrack: 17 } },
  { id: 'landing_page',               label: 'Landing page',                  group: 'Outside Retainer',
    initialBuild: { standard: 10, fastTrack: 5 }, amendCycles: 2,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 3, fastTrack: 3 }, formalApproval: null,
    overall: { standard: 29, fastTrack: 10 } },
  { id: 'promo_page',                 label: 'Promo page (existing site)',    group: 'Outside Retainer',
    initialBuild: { standard: 10, fastTrack: 5 }, amendCycles: 3,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: null,
    overall: { standard: 33, fastTrack: 12 } },
  { id: 'print_mockups',              label: 'Print (printed mock-ups)',      group: 'Outside Retainer',
    initialBuild: { standard: 12, fastTrack: 5 }, amendCycles: 0,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 0, fastTrack: 0 }, formalApproval: null,
    overall: { standard: 17, fastTrack: 6 } },
  { id: 'print_leaflet',              label: 'Print (leaflet/folded flyer)',  group: 'Outside Retainer',
    initialBuild: { standard: 7,  fastTrack: 3 }, amendCycles: 0,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 0, fastTrack: 0 }, formalApproval: null,
    overall: { standard: 12, fastTrack: 4 } },

  // ── Special (BugHerd flow — handled outside this catalog's timing) ──────
  { id: 'website_change',             label: 'Website Change (BugHerd)',      group: 'Special',
    initialBuild: { standard: 0, fastTrack: 0 }, amendCycles: 0,
    approval: null, amendsBuild: { standard: 0, fastTrack: 0 }, formalApproval: null,
    overall: { standard: 0, fastTrack: 0 } },
]

export function getRequestType(id: string | null | undefined): RequestType | null {
  if (!id) return null
  return REQUEST_TYPE_CATALOG.find(t => t.id === id) ?? null
}

export function requestTypeLabel(id: string | null | undefined): string {
  return getRequestType(id)?.label ?? (id ?? '').replace(/_/g, ' ')
}
