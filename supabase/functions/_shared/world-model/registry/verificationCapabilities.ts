/**
 * Verification read-coverage capabilities (Slice C): two `access: 'read'`,
 * `scope: 'workspace'` capabilities that extend the aware loop's in-turn read
 * surface to the Verification workspace tab, which had no dynamic read verb:
 *
 *   get_verification_status:        the org's cached trust tier + verification
 *                                   facets (nonprofit_trust_signals)
 *   list_verification_attestations: the org's active, signed verified claims
 *                                   (verification_attestations)
 *
 * The Verification tab (workspaceAtlas.ts `verification`) is "the organization's
 * verification status and the documents behind its public trust profile". These
 * two reads let Phil answer "am I verified / what is my trust tier / what has
 * been verified about us and when" grounded in the real tables that back the
 * Verified Nonprofit Graph (migration 20260518021358_verification_foundation_v1).
 *
 * Defined in a sibling module rather than appended to catalog.ts (already over
 * the 400-line cap), mirroring readCoverageCapabilities.ts: catalog.ts spreads
 * VERIFICATION_CAPABILITIES into the frozen CAPABILITY_CATALOG, so the registry,
 * resolution, scope backstop, and adapters pick both up with no further change.
 *
 * SECURITY: every handler is tenant-scoped.
 *   - get_verification_status reads nonprofit_trust_signals `.eq('nonprofit_id',
 *     ctx.nonprofitId!)` (that table's PK is nonprofit_id, one row per org).
 *   - list_verification_attestations first resolves the org's OWN `ein_norm`
 *     from `nonprofits` `.eq('id', ctx.nonprofitId!)`, then filters attestations
 *     by that ein_norm. Attestations are keyed by ein_norm (nonprofit_id is a
 *     nullable join convenience there), and EINs are unique per org, so scoping
 *     by the org's own ein_norm is tenant-safe and does not under-return the
 *     org's claims. invoke() has already rejected a null nonprofitId for these
 *     workspace-scope capabilities (resolve.ts). The service-role db bypasses
 *     RLS by design; tenant isolation is enforced in application code, exactly
 *     as every existing P0 workspace read verb does. Both tables are additionally
 *     public-readable by RLS (trust signals drive map badges; active attestations
 *     drive /verify), so no private surface is widened.
 *
 * PII: these reads project no personal contact data. Trust signals are computed
 * public facets; attestations project id, claim type/label, source, source_url,
 * status, checked/expires dates and a bounded public claim detail only. The
 * cryptographic signature and signing_key_id columns are deliberately NOT
 * selected (not useful to an operator, kept off the wire).
 *
 * CITATIONS (see readTools.ts CITABLE_ROW_SPECS):
 *   - get_verification_status maps its single status row to a ROW-ADDRESSABLE
 *     `nonprofit` citation keyed by the org's nonprofit id. The `nonprofit`
 *     citation kind's contract explicitly covers "PUBLIC verification score"
 *     (citation.ts), so the org's trust profile is cited under it with no new
 *     citation kind. An org with no computed signals row yields an empty list
 *     and degrades to a coarse framing source (honest "not verified yet").
 *   - list_verification_attestations maps to a single COARSE framing source
 *     (`citation: null`): there is no attestation-level citation kind in the
 *     closed set, so the model surfaces the verified claims as grounded framing
 *     but cannot forge a per-claim typed citation. This mirrors list_volunteers.
 *
 * No `any`. No em dashes.
 */

import type { Capability, CapabilityHandler } from './types.ts';
import { clampLimit, fmtDate } from './helpers.ts';

// ─── Helpers (local to this module) ─────────────────────────────────────

/** Cap on a free-text detail field so a fat row cannot blow the context budget. */
const DETAIL_MAX = 200;

/** Read a non-empty string field from an unknown value; null when absent or blank. */
const readText = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

/** Coerce an unknown into a bounded string detail, or null. Stringifies simple JSON. */
const boundDetail = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  let text: string;
  if (typeof value === 'string') text = value;
  else if (typeof value === 'number' || typeof value === 'boolean') text = String(value);
  else {
    try {
      text = JSON.stringify(value);
    } catch {
      return null;
    }
  }
  const trimmed = text.trim();
  if (trimmed.length === 0 || trimmed === '{}' || trimmed === 'null') return null;
  return trimmed.length > DETAIL_MAX ? trimmed.slice(0, DETAIL_MAX) : trimmed;
};

/** True only for a strict boolean true (a missing / non-bool facet reads false). */
const readFlag = (value: unknown): boolean => value === true;

/** Coerce a jsonb array facet into a bounded array of trimmed strings. */
const readFacetArray = (value: unknown, max = 25): string[] => {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    const s = readText(item);
    if (!s) continue;
    out.push(s);
    if (out.length >= max) break;
  }
  return out;
};

/** Read the jsonb facets object off a trust-signals row; {} when absent. */
const readFacets = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

/**
 * The trust-tier ladder labels, indexed by tier (migration
 * 20260518021358_verification_foundation_v1 compute_trust_tier):
 * 0=Listed, 1=Active, 2=Transparent, 3=Operated, 4=Endorsed.
 */
const TRUST_TIER_LABELS: readonly string[] = [
  'Listed',
  'Active',
  'Transparent',
  'Operated',
  'Endorsed',
];

/**
 * Human labels for the CHECK-constrained attestation claim_type values (same
 * migration, verification_attestations_claim_type_check). An unknown claim_type
 * falls back to the raw value so a new claim type is still surfaced honestly.
 */
const CLAIM_TYPE_LABELS: Readonly<Record<string, string>> = {
  'irs.exists': 'IRS: registered exempt organization',
  'irs.tax_deductible': 'IRS: tax-deductible (Publication 78)',
  'irs.in_good_standing': 'IRS: in good standing (not auto-revoked)',
  'irs.form_990_filed': 'IRS: Form 990 filed',
  'state.registered': 'State charity registration',
  'identity.officer_verified': 'Identity: officer verified',
  'identity.payment_active': 'Identity: payment rails active',
  'endorsement.candid_seal': 'Endorsement: Candid seal',
  'endorsement.charity_navigator': 'Endorsement: Charity Navigator',
};

// ─── 1. get_verification_status (workspace, read) ───────────────────────

const getVerificationStatusHandler: CapabilityHandler = async (_args, ctx) => {
  const { data, error } = await ctx.db
    .from('nonprofit_trust_signals')
    .select('nonprofit_id, trust_tier, facets, computed_at')
    .eq('nonprofit_id', ctx.nonprofitId!)
    .limit(1);

  if (error) {
    return { ok: false, error: error.message || 'Failed to load verification status' };
  }

  const rows = Array.isArray(data) ? data : [];
  const row = rows.length > 0 ? (rows[0] as Record<string, unknown>) : null;

  // No computed trust-signals row: the org is not on the verified graph yet.
  // Return an empty list so readTools maps this to a coarse framing source and
  // the model answers honestly ("no public verification signals yet") without a
  // forged citation.
  if (!row) {
    return {
      ok: true,
      data: { nonprofitId: ctx.nonprofitId, count: 0, signals: [] },
      provenance: { source: 'nonprofit_trust_signals', asOf: new Date().toISOString() },
    };
  }

  const facets = readFacets(row.facets);
  const trustTier = clampLimit(row.trust_tier, 0, 4, 0);
  const trustTierLabel = TRUST_TIER_LABELS[trustTier] ?? 'Listed';
  const taxDeductible = readFlag(facets.tax_deductible);
  const goodStanding = readFlag(facets.good_standing);
  const recent990Filed = readFlag(facets.recent_990_filed);
  const statesRegistered = readFacetArray(facets.states_registered);
  const officerVerified = readFlag(facets.officer_verified);
  const paymentActive = readFlag(facets.payment_active);
  const endorsements = readFacetArray(facets.endorsements);
  const lastVerifiedAt =
    fmtDate(readText(facets.last_verified_at)) ?? fmtDate(row.computed_at as string | null);

  const highlights: string[] = [];
  if (taxDeductible) highlights.push('tax-deductible');
  if (goodStanding) highlights.push('in good standing');
  if (recent990Filed) highlights.push('990 filed');
  if (statesRegistered.length > 0) {
    highlights.push(
      `${statesRegistered.length} state registration${statesRegistered.length === 1 ? '' : 's'}`,
    );
  }
  if (officerVerified) highlights.push('officer verified');
  if (paymentActive) highlights.push('payment active');
  if (endorsements.length > 0) {
    highlights.push(`${endorsements.length} endorsement${endorsements.length === 1 ? '' : 's'}`);
  }
  const summary =
    `Trust tier ${trustTier} (${trustTierLabel})` +
    (highlights.length > 0 ? `: ${highlights.join(', ')}.` : '.');

  const status = {
    nonprofitId: String(row.nonprofit_id ?? ctx.nonprofitId ?? ''),
    trustTier,
    trustTierLabel,
    irsExists: readFlag(facets.irs_exists),
    taxDeductible,
    goodStanding,
    recent990Filed,
    statesRegistered,
    officerVerified,
    paymentActive,
    endorsements,
    lastVerifiedAt,
    summary,
  };

  return {
    ok: true,
    data: { nonprofitId: ctx.nonprofitId, count: 1, signals: [status] },
    provenance: { source: 'nonprofit_trust_signals', asOf: new Date().toISOString() },
  };
};

const getVerificationStatus: Capability = {
  name: 'get_verification_status',
  description:
    "Use when the user asks about THIS nonprofit's verification status, trust tier, or " +
    'what the public trust profile shows: whether they are verified, IRS tax-deductible, ' +
    'in good standing, whether a recent 990 is on file, state registrations, officer / ' +
    'payment verification, or third-party endorsements. Returns the cached trust tier ' +
    '(0 Listed, 1 Active, 2 Transparent, 3 Operated, 4 Endorsed) and the boolean facets ' +
    'behind it. Do NOT use for the itemized signed claims (use list_verification_attestations) ' +
    'or for another org (this is the workspace org only).',
  access: 'read',
  scope: 'workspace',
  domain: 'general',
  input: { type: 'object', properties: {}, required: [] },
  output: {
    type: 'object',
    description: "The workspace org's cached trust tier and verification facets.",
    fields: { count: { type: 'number' }, signals: { type: 'array' } },
  },
  preconditions: { requiredEntities: ['organization'], requiresAuth: true },
  handler: getVerificationStatusHandler,
  tags: ['verification', 'trust', 'overview'],
};

// ─── 2. list_verification_attestations (workspace, read) ────────────────

const listVerificationAttestationsHandler: CapabilityHandler = async (args, ctx) => {
  const limit = clampLimit(args.limit, 1, 25, 15);

  // Resolve the org's OWN ein_norm (tenant-scoped by ctx.nonprofitId). Attestations
  // are keyed by ein_norm; the nonprofit_id column there is a nullable join
  // convenience, so filtering by the org's own ein_norm is both tenant-safe (EINs
  // are unique per org) and complete (it does not miss ein-keyed claims).
  const orgRes = await ctx.db
    .from('nonprofits')
    .select('id, ein_norm')
    .eq('id', ctx.nonprofitId!)
    .limit(1);

  if (orgRes.error) {
    return { ok: false, error: orgRes.error.message || 'Failed to load verification records' };
  }

  const orgRows = Array.isArray(orgRes.data) ? orgRes.data : [];
  const einNorm =
    orgRows.length > 0 ? readText((orgRows[0] as Record<string, unknown>).ein_norm) : null;

  // No EIN on file: the org cannot have IRS-derived attestations yet. Return an
  // empty list so the read degrades to a coarse framing source honestly.
  if (!einNorm) {
    return {
      ok: true,
      data: { nonprofitId: ctx.nonprofitId, count: 0, attestations: [] },
      provenance: { source: 'verification_attestations', asOf: new Date().toISOString() },
    };
  }

  const { data, error } = await ctx.db
    .from('verification_attestations')
    .select('id, claim_type, claim_value, source, source_url, status, checked_at, expires_at')
    .eq('ein_norm', einNorm)
    .eq('status', 'active')
    .order('checked_at', { ascending: false, nullsFirst: false })
    .limit(limit);

  if (error) {
    return { ok: false, error: error.message || 'Failed to load verification records' };
  }

  const rows = Array.isArray(data) ? data : [];
  const attestations = rows.map((row) => {
    const r = row as Record<string, unknown>;
    const claimType = readText(r.claim_type) ?? 'unknown';
    return {
      id: String(r.id ?? ''),
      claimType,
      claimLabel: CLAIM_TYPE_LABELS[claimType] ?? claimType,
      detail: boundDetail(r.claim_value),
      source: readText(r.source),
      sourceUrl: readText(r.source_url),
      status: readText(r.status) ?? 'active',
      checkedAt: fmtDate(r.checked_at as string | null),
      expiresAt: fmtDate(r.expires_at as string | null),
    };
  });

  return {
    ok: true,
    data: { nonprofitId: ctx.nonprofitId, count: attestations.length, attestations },
    provenance: { source: 'verification_attestations', asOf: new Date().toISOString() },
  };
};

const listVerificationAttestations: Capability = {
  name: 'list_verification_attestations',
  description:
    'Use when the user asks WHAT has been verified about THIS nonprofit and by whom: the ' +
    'itemized, signed verified claims behind the public trust profile (the documents / ' +
    'attestations the Verification tab shows). Returns active attestations with id, ' +
    'claimType, claimLabel, source, sourceUrl, status, checkedAt, expiresAt. Do NOT use ' +
    'for the single overall trust tier (use get_verification_status).',
  access: 'read',
  scope: 'workspace',
  domain: 'general',
  input: {
    type: 'object',
    properties: {
      limit: {
        type: 'integer',
        description: 'Maximum attestations to return (1-25). Default 15.',
        minimum: 1,
        maximum: 25,
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: "The workspace org's active, signed verification claims.",
    fields: { count: { type: 'number' }, attestations: { type: 'array' } },
  },
  preconditions: { requiredEntities: ['organization'], requiresAuth: true },
  handler: listVerificationAttestationsHandler,
  tags: ['verification', 'trust', 'attestations'],
};

/**
 * The verification read capabilities (trust status + signed attestations).
 * Spread into CAPABILITY_CATALOG by catalog.ts.
 */
export const VERIFICATION_CAPABILITIES: readonly Capability[] = Object.freeze([
  getVerificationStatus,
  listVerificationAttestations,
]);
