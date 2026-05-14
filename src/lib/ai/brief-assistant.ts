// Shared types, prompt builders, and reply parser for the AI brief
// assistant. Both /api/ai/check-brief and /api/ai/improve-brief import from
// here so the system preamble (and its cache key) stay identical.

import 'server-only'
import fs from 'node:fs'
import path from 'node:path'
import { REQUEST_TYPE_CATALOG } from '@/lib/request-types'

export type BriefAssistRequest = {
  requestType: string         // catalog id, e.g. 'cat_ads'
  requestTypeLabel: string    // display label, e.g. 'Cat Ads'
  fastTrack: boolean
  draft: string
}

export type BriefIssue = {
  field?: string
  severity: 'warning' | 'info' | 'success'
  message: string
}

export type BriefAssistResponse = {
  summary: string
  issues: BriefIssue[]
  refined?: string  // /improve-brief only
}

// ── Brand guidelines (optional, hot-swappable) ────────────────────────────
//
// If the operator drops a file at `docs/brand-guidelines.md`, it gets
// inlined into the system prompt verbatim — no code change required. We
// read it once at module init; the route handler runs in a fresh function
// instance per cold start so a redeploy picks up edits.

const BRAND_FALLBACK = `
No brand-guidelines document is present yet. Use generic best practice:
- Verify any product claims against iNova's approved copy before publishing.
- Reference brand names exactly (Difflam, Duro-Tuss, Demazin, Betadine, DermaVeen) — never generic terms.
- Pharma context: do not invent dosage, indication, or efficacy claims; flag any in the brief that look unverified.
`.trim()

function loadBrandGuidelines(): string {
  try {
    const filepath = path.join(process.cwd(), 'docs', 'brand-guidelines.md')
    if (!fs.existsSync(filepath)) return BRAND_FALLBACK
    const raw = fs.readFileSync(filepath, 'utf8').trim()
    return raw.length > 0 ? raw : BRAND_FALLBACK
  } catch {
    return BRAND_FALLBACK
  }
}

const BRAND_GUIDELINES = loadBrandGuidelines()

// ── Request-type catalog summary (injected into the system prompt) ────────

function buildCatalogSummary(): string {
  // List each leaf type and its group so the model knows the universe of
  // request types the user might pick. Sub-items (parentId set) are
  // included indented under their parent. Cap labels at one line each.
  const lines: string[] = []
  for (const t of REQUEST_TYPE_CATALOG) {
    if (t.parentId) continue
    lines.push(`- ${t.id} — ${t.label} [${t.group}${t.hasChildren ? ', category' : ''}]`)
    if (t.hasChildren) {
      for (const c of REQUEST_TYPE_CATALOG) {
        if (c.parentId === t.id) lines.push(`    - ${c.id} — ${c.label}`)
      }
    }
  }
  return lines.join('\n')
}

const CATALOG_SUMMARY = buildCatalogSummary()

// ── Per-request-type field hints ──────────────────────────────────────────
//
// Quick lookup of "what fields a good brief for this type usually has". The
// model uses these to call out missing information. Keep terse — the model
// fills in nuance from context.

const FIELD_HINTS: Record<string, string> = {
  cat_ads:              'brand · target audience · key message · mandatory claims · sizes/formats · deadline · channel · headlines · supporting visuals',
  digital_assets:       'brand · placement (CWH / grocery) · key message · sizes/formats · CTA · deadline · supporting visuals',
  point_of_sale:        'brand · placement venue · sizes/formats · key message · quantity · supplier · deadline',
  approved_emails_edms: 'subject line · sender · audience segment · CTA · key offer · send date · suppression rules',
  sales_aids:           'audience (HCP/rep/consumer) · session length · page count target · key data/claims · references',
  detailers:            'audience (HCP) · session length · page count · key data/claims · approval references',
  powerpoint:           'audience · session length · slide count · key messages · existing template?',
  deal_sheets:          'brand · channel · offer details · validity dates · audience · regulatory references',
  social_facebook_new:  'page name · admins · about/bio copy · profile + cover images · linked Business Manager',
  social_instagram_new: 'handle · bio copy · profile image · linked Facebook page · category',
  social_youtube_new:   'channel name · description · banner/avatar · linked Google account · category',
  social_tiktok_new:    'handle · bio · profile image · linked business account',
  social_youtube_upload:'video file or link · title · description · tags · thumbnail · visibility · scheduling',
  social_sm_access:     'platform(s) · access level · user emails to add/remove · effective date',
  social_iapprovit:     'platform · post copy · asset · scheduling · approver',
  social_misc:          'platform · objective · deliverables · audience · scheduling',
  key_visuals:          'usage rights · source files · dimensions · deadline · brand',
  product_renders:      'product · angles required · resolution · usage · deadline',
  complex_changes:      'project · scope of changes · references · risks · deadline',
  simple_changes:       'project · what to change · why · deadline',
  videos:               'format/duration · script status · talent · music · voice-over · captions · deliverables (16:9 / 9:16 / 1:1)',
  website_multi:        'URL · IA / page list · copy source · hero asset · CTA · integrations · deadline · approver',
  website_microsite:    'URL · IA / page list · copy source · hero asset · CTA · integrations · deadline · approver',
  landing_page:         'URL · headline · supporting copy · hero asset · CTA · deadline · approver',
  promo_page:           'host URL · placement · copy · asset · CTA · validity dates',
  print_mockups:        'dieline · finished size · bleed · stock · print quantity · supplier',
  print_leaflet:        'fold style · finished size · bleed · stock · print quantity · supplier',
}

function fieldHintsFor(id: string): string {
  return FIELD_HINTS[id] ?? 'brand · audience · key message · deliverables · deadline · approver'
}

// ── Prompt builders ───────────────────────────────────────────────────────

const SHARED_PREAMBLE = `
You are a senior creative producer at Group 24/7, an agency that builds pharmaceutical marketing assets for iNova Pharmaceuticals (Australia/NZ — brands include Difflam, Duro-Tuss, Demazin, Betadine, DermaVeen). You review creative briefs that clients write before submitting them through the agency's request form.

CONTEXT: iNova briefs are reviewed under TGA / pharma compliance. Product claims, dosage references, and approved-language are sensitive — flag anything that looks unverified.

REQUEST TYPE CATALOG (the user picked one of these):
${CATALOG_SUMMARY}

BRAND GUIDELINES:
${BRAND_GUIDELINES}

OUTPUT FORMAT (strict): reply with a single JSON object — no prose before or after, no code fence. Always include "summary" (one short sentence) and "issues" (array of {field?, severity, message} objects). "severity" is one of "warning", "info", or "success".
`.trim()

const CHECK_FOOTER = `
TASK: proofreading + completeness only. Find:
1. spelling and obvious grammar errors
2. unclear sentences
3. missing brief fields for the user's request type (see "Typical fields" in the user message)

Do NOT rewrite the brief or suggest tone/strategy improvements — that's a separate "Improve" mode.

Use severity "warning" for true problems (missing required fields, real spelling errors, unverified claims). Use "info" for nice-to-haves. Use "success" only when the brief is solid — at most one success entry.

Reply with: {"summary": "<one short sentence>", "issues": [{"field": "<optional>", "severity": "warning"|"info"|"success", "message": "<one line>"}]}
`.trim()

const IMPROVE_FOOTER = `
TASK: strengthen the brief. Suggest:
1. clarity improvements (audience specificity, deadline precision, deliverable counts/sizes)
2. structural gaps for the user's request type
3. generic best-practice pointers (singular call-to-action, measurable success criteria)
4. brand-compliance reminders per the guidelines above

Then produce a "refined" field: the same brief rewritten with your improvements applied. Keep the user's voice and any client-specific facts; do not invent product claims, dosage, or dates. Where the user has gaps, leave a clearly-marked TODO (e.g. "[TODO: confirm deadline]") rather than making up a value.

Reply with: {"summary": "<one short sentence>", "issues": [{"field": "<optional>", "severity": "warning"|"info"|"success", "message": "<one line>"}], "refined": "<full rewritten brief>"}
`.trim()

export function buildSystemPrompt(mode: 'check' | 'improve'): string {
  return mode === 'check'
    ? `${SHARED_PREAMBLE}\n\n${CHECK_FOOTER}`
    : `${SHARED_PREAMBLE}\n\n${IMPROVE_FOOTER}`
}

export function buildUserMessage(req: BriefAssistRequest): string {
  return [
    `Request type: ${req.requestTypeLabel} (${req.requestType})`,
    `Fast Track: ${req.fastTrack ? 'yes' : 'no'}`,
    `Typical fields for this type: ${fieldHintsFor(req.requestType)}`,
    '',
    '--- DRAFT ---',
    req.draft.trim(),
  ].join('\n')
}

// ── Reply parser ──────────────────────────────────────────────────────────

export function parseJsonReply(text: string): BriefAssistResponse {
  // Strip code fences if the model ignored the "no code fence" instruction.
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/, '')
    .trim()

  try {
    const obj = JSON.parse(cleaned)
    if (typeof obj !== 'object' || obj === null) throw new Error('not an object')
    const summary = typeof obj.summary === 'string' ? obj.summary : ''
    const issues = Array.isArray(obj.issues)
      ? obj.issues
          .filter((i: any) => i && typeof i.message === 'string')
          .map((i: any) => ({
            field:    typeof i.field === 'string' ? i.field : undefined,
            severity: (i.severity === 'warning' || i.severity === 'success') ? i.severity : 'info',
            message:  i.message,
          })) as BriefIssue[]
      : []
    const refined = typeof obj.refined === 'string' && obj.refined.trim() ? obj.refined : undefined
    return { summary, issues, refined }
  } catch (e) {
    // Last-resort fallback so a malformed reply doesn't break the UI. Log
    // once so we can iterate on the prompt when this fires.
    console.warn('[brief-assistant] failed to parse JSON reply:', text.slice(0, 200))
    return {
      summary: text.slice(0, 280),
      issues: [{ severity: 'info', message: 'The AI returned unstructured feedback. Showing the raw response above.' }],
    }
  }
}
