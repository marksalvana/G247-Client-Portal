// iNova Pharmaceuticals — request-type catalog.
// All durations are in working days (w.d.). See docs/request-timelines.md
// for the source of truth and the rules around Fast Track / amends.
//
// A node can either be a leaf request type (turnaround set, Fillout opens
// directly) or a category with children (the picker drills into a sub-grid
// before showing turnaround + Fillout). Children inherit the parent's
// timing unless they override individual fields.

export type RequestGroup = 'Inside Retainer' | 'Outside Retainer' | 'Special'

type Pair = { standard: number; fastTrack: number }

export type RequestType = {
  id: string
  label: string
  group: RequestGroup
  /** When set, this node is a child of `parentId`. */
  parentId?: string
  /** When set, this node is a category and clicking it shows sub-options. */
  hasChildren?: boolean
  initialBuild?: Pair
  amendCycles?: number
  approval?: Pair | null
  amendsBuild?: Pair
  formalApproval?: number | null
  overall?: Pair
}

const ZERO: Pair = { standard: 0, fastTrack: 0 }

// ── Catalog ──────────────────────────────────────────────────────────────────
//
// Numbers come straight from the latest iNova turnaround spreadsheet. Where
// the spreadsheet merges historically-distinct types (e.g. CWH + Grocery
// digital assets, POS new + adjustments) we use a single consolidated entry
// here too. Children for the Social Media category come from the social-media
// sub-options screenshot iNova shared.

export const REQUEST_TYPE_CATALOG: RequestType[] = [
  // ── Inside Retainer ────────────────────────────────────────────────────────
  { id: 'cat_ads',                label: 'Cat Ads',                 group: 'Inside Retainer',
    initialBuild: { standard: 5,  fastTrack: 2 }, amendCycles: 2,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: 2,
    overall: { standard: 22, fastTrack: 7 } },

  { id: 'sales_aids',             label: 'Sales aids',              group: 'Inside Retainer',
    initialBuild: { standard: 10, fastTrack: 4 }, amendCycles: 3,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: 2,
    overall: { standard: 33, fastTrack: 11 } },

  { id: 'deal_sheets',            label: 'Deal sheets',             group: 'Inside Retainer',
    initialBuild: { standard: 5,  fastTrack: 1 }, amendCycles: 2,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 1, fastTrack: 1 }, formalApproval: 2,
    overall: { standard: 20, fastTrack: 6 } },

  { id: 'approved_emails_edms',   label: 'Approved emails / EDMs',  group: 'Inside Retainer',
    initialBuild: { standard: 10, fastTrack: 7 }, amendCycles: 3,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: 2,
    overall: { standard: 33, fastTrack: 14 } },

  { id: 'digital_assets',         label: 'Digital Assets (CWH/Grocery)', group: 'Inside Retainer',
    initialBuild: { standard: 10, fastTrack: 7 }, amendCycles: 4,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: 2,
    overall: { standard: 39, fastTrack: 16 } },

  { id: 'point_of_sale',          label: 'Point of Sale',           group: 'Inside Retainer',
    initialBuild: { standard: 10, fastTrack: 5 }, amendCycles: 4,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: 2,
    overall: { standard: 39, fastTrack: 14 } },

  { id: 'powerpoint',             label: 'PowerPoint',              group: 'Inside Retainer',
    initialBuild: { standard: 15, fastTrack: 8 }, amendCycles: 4,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: 2,
    overall: { standard: 44, fastTrack: 17 } },

  // Category — opens a sub-grid (Facebook, Instagram, …). Children inherit
  // these timings unless they override (none do today).
  { id: 'social_media',           label: 'Social Media',            group: 'Inside Retainer', hasChildren: true,
    initialBuild: { standard: 12, fastTrack: 4 }, amendCycles: 3,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: 2,
    overall: { standard: 35, fastTrack: 11 } },

  { id: 'social_facebook_new',       label: 'Facebook — new page',          group: 'Inside Retainer', parentId: 'social_media' },
  { id: 'social_instagram_new',      label: 'Instagram — new account',      group: 'Inside Retainer', parentId: 'social_media' },
  { id: 'social_youtube_new',        label: 'YouTube — new channel',        group: 'Inside Retainer', parentId: 'social_media' },
  { id: 'social_sm_access',          label: 'SM User / Agency access',      group: 'Inside Retainer', parentId: 'social_media' },
  { id: 'social_iapprovit',          label: 'iApprovit',                    group: 'Inside Retainer', parentId: 'social_media' },
  { id: 'social_tiktok_new',         label: 'TikTok — new account',         group: 'Inside Retainer', parentId: 'social_media' },
  { id: 'social_youtube_upload',     label: 'YouTube — video upload',       group: 'Inside Retainer', parentId: 'social_media' },
  { id: 'social_misc',               label: 'Misc. Requests',               group: 'Inside Retainer', parentId: 'social_media' },

  { id: 'key_visuals',            label: 'Key Visuals',             group: 'Inside Retainer',
    initialBuild: { standard: 20, fastTrack: 10 }, amendCycles: 5,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 4, fastTrack: 4 }, formalApproval: 2,
    overall: { standard: 65, fastTrack: 21 } },

  { id: 'product_renders',        label: 'Product renders',         group: 'Inside Retainer',
    initialBuild: { standard: 1,  fastTrack: 2 }, amendCycles: 1,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: 2,
    overall: { standard: 12, fastTrack: 5 } },

  { id: 'complex_changes',        label: 'Complex changes',         group: 'Inside Retainer',
    initialBuild: { standard: 5,  fastTrack: 2 }, amendCycles: 3,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 4, fastTrack: 4 }, formalApproval: 2,
    overall: { standard: 34, fastTrack: 9 } },

  { id: 'simple_changes',         label: 'Simple changes',          group: 'Inside Retainer',
    initialBuild: { standard: 2,  fastTrack: 1 }, amendCycles: 1,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: 2,
    overall: { standard: 13, fastTrack: 4 } },

  { id: 'detailers',              label: 'Detailers',               group: 'Inside Retainer',
    initialBuild: { standard: 15, fastTrack: 8 }, amendCycles: 4,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: 2,
    overall: { standard: 44, fastTrack: 17 } },

  // ── Outside Retainer ───────────────────────────────────────────────────────
  // Website Support is a category — children are the existing website request
  // types. Add more sub-options as iNova confirms them.
  { id: 'website_support',        label: 'Website Support',         group: 'Outside Retainer', hasChildren: true },

  { id: 'website_multi',          label: 'Website (Multi page)',    group: 'Outside Retainer', parentId: 'website_support',
    initialBuild: { standard: 25, fastTrack: 10 }, amendCycles: 5,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 4, fastTrack: 4 }, formalApproval: null,
    overall: { standard: 70, fastTrack: 21 } },
  { id: 'website_microsite',      label: 'Website (Microsite)',     group: 'Outside Retainer', parentId: 'website_support',
    initialBuild: { standard: 15, fastTrack: 10 }, amendCycles: 3,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 4, fastTrack: 4 }, formalApproval: null,
    overall: { standard: 44, fastTrack: 17 } },
  { id: 'landing_page',           label: 'Landing page',            group: 'Outside Retainer', parentId: 'website_support',
    initialBuild: { standard: 10, fastTrack: 5 }, amendCycles: 2,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 3, fastTrack: 3 }, formalApproval: null,
    overall: { standard: 29, fastTrack: 10 } },
  { id: 'promo_page',             label: 'Promo page (existing site)', group: 'Outside Retainer', parentId: 'website_support',
    initialBuild: { standard: 10, fastTrack: 5 }, amendCycles: 3,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 2, fastTrack: 2 }, formalApproval: null,
    overall: { standard: 33, fastTrack: 12 } },

  { id: 'print_mockups',          label: 'Print (printed mock-ups)', group: 'Outside Retainer',
    initialBuild: { standard: 12, fastTrack: 5 }, amendCycles: 0,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: ZERO, formalApproval: null,
    overall: { standard: 17, fastTrack: 6 } },

  { id: 'print_leaflet',          label: 'Print (leaflet/folded flyer)', group: 'Outside Retainer',
    initialBuild: { standard: 7, fastTrack: 3 }, amendCycles: 0,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: ZERO, formalApproval: null,
    overall: { standard: 12, fastTrack: 4 } },

  { id: 'videos',                 label: 'Videos',                  group: 'Outside Retainer',
    initialBuild: { standard: 10, fastTrack: 5 }, amendCycles: 3,
    approval: { standard: 4, fastTrack: 1 }, amendsBuild: { standard: 4, fastTrack: 4 }, formalApproval: null,
    overall: { standard: 39, fastTrack: 12 } },

  // ── Special ─────────────────────────────────────────────────────────────────
  // Website Change (BugHerd) bypasses the timing flow entirely — kept as a
  // top-level shortcut so the request page can render it next to the picker.
  { id: 'website_change',         label: 'Website Change (BugHerd)', group: 'Special' },
]

// ── Lookups ─────────────────────────────────────────────────────────────────

const BY_ID = new Map(REQUEST_TYPE_CATALOG.map(t => [t.id, t]))

export function getRequestType(id: string | null | undefined): RequestType | null {
  if (!id) return null
  return BY_ID.get(id) ?? null
}

// Resolved timing for a node — falls back to the parent when the child
// doesn't override individual fields. Returns null for category nodes that
// have no timing of their own and no children with a leaf-resolved timing.
export function resolveTiming(id: string | null | undefined) {
  const node = getRequestType(id)
  if (!node) return null
  const parent = node.parentId ? getRequestType(node.parentId) : null
  const pick = <K extends keyof RequestType>(k: K) =>
    (node[k] !== undefined ? node[k] : parent?.[k])
  const initialBuild   = pick('initialBuild')   as Pair | undefined
  const amendCycles    = pick('amendCycles')    as number | undefined
  const approval       = pick('approval')       as Pair | null | undefined
  const amendsBuild    = pick('amendsBuild')    as Pair | undefined
  const formalApproval = pick('formalApproval') as number | null | undefined
  const overall        = pick('overall')        as Pair | undefined
  if (!initialBuild || !overall) return null
  return {
    initialBuild,
    amendCycles: amendCycles ?? 0,
    approval: approval ?? null,
    amendsBuild: amendsBuild ?? ZERO,
    formalApproval: formalApproval ?? null,
    overall,
  }
}

export function getChildren(parentId: string): RequestType[] {
  return REQUEST_TYPE_CATALOG.filter(t => t.parentId === parentId)
}

export function requestTypeLabel(id: string | null | undefined): string {
  return getRequestType(id)?.label ?? (id ?? '').replace(/_/g, ' ')
}

// Top-level entries shown on the picker — children are reached by drilling
// into their parent category.
export function getRootsByGroup() {
  const roots = REQUEST_TYPE_CATALOG.filter(t => !t.parentId)
  return {
    inside:  roots.filter(t => t.group === 'Inside Retainer'),
    outside: roots.filter(t => t.group === 'Outside Retainer'),
    special: roots.filter(t => t.group === 'Special'),
  }
}
