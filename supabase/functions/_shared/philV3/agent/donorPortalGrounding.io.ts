/**
 * Donor Portal statutory, boundary, and multi-rail grounding (Edge / Deno runtime).
 *
 * Supplies two pure domain pieces for Donor <-> Phil turns:
 *   1. Donor-scoped structural grounding bundles (`callerScope === 'donor_portal'`)
 *      that plan only RLS-scoped donor read capabilities (`list_my_donations`,
 *      `list_my_tax_receipts`, `list_supported_org_updates`) and never plan
 *      internal staff CRM, finance, or institutional grant reads, plus a DAF
 *      phrase detector so "DAF grants" does not mis-score institutional `grants`.
 *   2. Citable statutory and scope-boundary `RetrievedSource` anchors derived
 *      from the published `US` and `US-CA` jurisdiction packs and the Donor
 *      Portal visibility contract, so cite-or-strip (`verifyTurn`) preserves
 *      legitimate explanations of DAF tax substantiation, quid-pro-quo event
 *      splits, California's $2,000,000 audit threshold, Every.org / Zeffy /
 *      Chariot rail mechanics, and donor privacy boundaries.
 *
 * Pure domain facts about charitable law and Mind Light's rail/scope contracts
 * (never model shims). No I/O, no `any`, no em dashes.
 */

import { US } from '../../jurisdiction/packs/us.ts';
import { US_CA } from '../../jurisdiction/packs/us-ca.ts';
import {
  getStakeholderPortalDescriptor,
  resolveStakeholderPersona,
} from './stakeholderPortals.io.ts';
import type { RetrievedSource } from './types.ts';

/** Donor-scoped zero-arg read capabilities safe for structural grounding in `/giving`. */
export const DONOR_PORTAL_GROUNDABLE_CAPABILITIES: readonly string[] = [
  'list_my_donations',
  'list_my_tax_receipts',
  'list_supported_org_updates',
] as const;

export const DONOR_PORTAL_FLOOR: readonly string[] = [
  'list_my_donations',
  'list_supported_org_updates',
] as const;

export interface DonorPortalBundle {
  readonly id: string;
  readonly capabilities: readonly string[];
  readonly terms: readonly string[];
  readonly pages: readonly string[];
}

export const DONOR_PORTAL_BUNDLES: readonly DonorPortalBundle[] = [
  {
    id: 'donor_tax_receipts',
    capabilities: ['list_my_tax_receipts', 'list_my_donations'],
    terms: [
      'receipt',
      'tax',
      'deduct',
      'cpa',
      'accountant',
      '501(c)(3)',
      '501c3',
      'quid pro quo',
      'ticket',
      'statement',
      'annual summary',
      'daf',
      'donor-advised',
      'donor advised',
      'dafpay',
      'chariot',
    ],
    pages: ['receipts', 'tax'],
  },
  {
    id: 'donor_portfolio',
    capabilities: ['list_my_donations', 'list_my_tax_receipts'],
    terms: [
      'donat',
      'gift',
      'gave',
      'giving',
      'portfolio',
      'recurring',
      'monthly',
      'pause',
      'cancel',
      'every.org',
      'zeffy',
      'fidelity',
      'schwab',
      'vanguard',
      'tracking',
      'history',
    ],
    pages: ['giving', 'donations', 'payment-methods'],
  },
  {
    id: 'donor_impact',
    capabilities: ['list_supported_org_updates', 'list_my_donations'],
    terms: [
      'impact',
      'outcome',
      'program',
      'milestone',
      'progress',
      'update',
      'happened',
      'shelter',
      'audit',
      '990',
      'verified',
      'standing',
    ],
    pages: ['impact', 'saved'],
  },
] as const;

const DAF_PHRASE_RE =
  /\b(?:daf|dafs|dafpay|donor[-\s]advised(?:\s+funds?)?|chariot|fidelity\s+charitable|schwab\s+charitable|vanguard\s+charitable)\b/i;

const INSTITUTIONAL_GRANT_INTENT_RE =
  /\b(?:rfps?|nofos?|lois?|grant\s+applications?|grant\s+proposals?|open\s+grants?|awarded\s+grants?|grant\s+allocations?|foundation\s+grants?|federal\s+grants?|submit\s+(?:a\s+|our\s+)?grant)\b/i;

/** True when the question names a Donor-Advised Fund (DAF) rather than an institutional grant. */
export function isDafDonorGrantPhrase(question: string): boolean {
  return DAF_PHRASE_RE.test(question);
}

/** True when explicit institutional grant-pipeline terms appear alongside a DAF mention. */
export function hasInstitutionalGrantIntent(question: string): boolean {
  return INSTITUTIONAL_GRANT_INTENT_RE.test(question);
}

/** Plan structural grounding strictly within `DONOR_PORTAL_GROUNDABLE_CAPABILITIES`. */
export function planDonorPortalGrounding(
  normalizedQuestion: string,
  normalizedPage: string,
  maxReads = 4,
): {
  readonly capabilities: readonly string[];
  readonly bundles: readonly string[];
  readonly usedFloor: boolean;
} {
  const scored = DONOR_PORTAL_BUNDLES.map((bundle, index) => {
    let score = 0;
    if (normalizedPage.length > 0 && bundle.pages.includes(normalizedPage)) score += 3;
    for (const term of bundle.terms) {
      if (normalizedQuestion.includes(term)) score += 1;
    }
    return { bundle, index, score };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index);

  const ordered =
    scored.length > 0
      ? scored.flatMap((entry) => [...entry.bundle.capabilities])
      : [...DONOR_PORTAL_FLOOR];

  const seen = new Set<string>();
  const capabilities: string[] = [];
  for (const name of ordered) {
    if (seen.has(name)) continue;
    if (!DONOR_PORTAL_GROUNDABLE_CAPABILITIES.includes(name)) continue;
    seen.add(name);
    capabilities.push(name);
    if (capabilities.length >= maxReads) break;
  }

  return {
    capabilities,
    bundles: scored.map((entry) => entry.bundle.id),
    usedFloor: scored.length === 0,
  };
}

/** True when the turn runs in Donor Portal scope or resolves to the `donor` persona. */
export function isDonorTurnContext(input: {
  readonly role?: string | null;
  readonly callerScope?: 'workspace' | 'donor_portal' | 'public' | null;
  readonly message?: string | null;
}): boolean {
  if (input.callerScope === 'donor_portal') return true;
  return resolveStakeholderPersona(input) === 'donor';
}

function findPackRequirement(
  clauses: ReadonlyArray<{
    readonly clauseId: string;
    readonly status: string;
    readonly authority: { readonly citation: string; readonly requirement: string };
  }>,
  clauseId: string,
): string {
  const found = clauses.find((c) => c.clauseId === clauseId && c.status === 'published');
  return found ? `${found.authority.citation}: ${found.authority.requirement}` : '';
}

export interface DonorPortalAnchorSpec {
  readonly read: string;
  readonly snippet: string;
}

function buildDonorAnchorSpecs(): readonly DonorPortalAnchorSpec[] {
  const donorPortal = getStakeholderPortalDescriptor('donor');
  const usAck = findPackRequirement(US.clauses, 'receipting.written_acknowledgment');
  const usQpq = findPackRequirement(US.clauses, 'receipting.quid_pro_quo_disclosure');
  const caStanding = findPackRequirement(US_CA.clauses, 'solicitation.platform_good_standing');

  return [
    {
      read: 'donor_portal_boundary',
      snippet:
        `Donor Impact & Giving Portal scope policy (${donorPortal.portalId}): ` +
        `Phil reads only the caller's own giving history (${donorPortal.readableScopes.join(', ')}) ` +
        'and the mission, statutory verification, programs, milestones, and campaigns a nonprofit officer has intentionally published. ' +
        `Other supporters' PII, donor rankings, internal bank balances, cash runway, payroll, and unapproved internal drafts (${donorPortal.withheldInternalScopes.join(', ')}) are strictly withheld.`,
    },
    {
      read: 'us_fed_daf_substantiation',
      snippet:
        'US Federal Donor-Advised Fund (DAF) substantiation rule (IRC 170): ' +
        'A donor claims the charitable income-tax deduction when contributing cash, stock, or crypto into a 501(c)(3) DAF sponsor (such as Fidelity Charitable, Schwab Charitable, or Vanguard Charitable). ' +
        'When recommending a subsequent DAF grant distribution via Chariot DAFpay or Every.org, neither the recipient nonprofit nor Every.org may issue a second tax-deductible 501(c)(3) receipt at grant time ($0.00 additional deduction); the donor receives a non-deductible grant acknowledgment instead.',
    },
    {
      read: 'us_fed_receipt_quid_pro_quo',
      snippet:
        `US Federal 501(c)(3) receipting and quid-pro-quo rules: ${usAck} ${usQpq} ` +
        'Direct 501(c)(3) gifts of $250 or more require contemporaneous written acknowledgment, and event or gala ticket payments exceeding $75 limit tax deductibility to the amount paid above the fair-market value of meals, goods, or services received.',
    },
    {
      read: 'us_ca_good_standing_and_audit',
      snippet:
        `California charitable platform standing and $2,000,000 audit threshold: ${caStanding} ` +
        'Under California Gov. Code 12586(e) (Nonprofit Integrity Act), independent CPA audited financial statements are mandatory starting at $2,000,000 in gross revenue; organizations below $2,000,000 substantiate current finances from connected books and board-approved budgets rather than CPA audits. Public IRS Form 990 filings are historical tax returns that trail current operations by 1 to 2 years.',
    },
    {
      read: 'giving_rails_wayfinding',
      snippet:
        'Mind Light multi-rail giving architecture across Every.org, Zeffy, and Chariot DAFpay: ' +
        'Every.org operates as a 501(c)(3) public charity processing cards, ACH, appreciated stock, crypto, and embedded Chariot DAFpay, issuing instant 501(c)(3) receipts for non-DAF gifts. ' +
        'Zeffy processes 0% fee direct nonprofit donations and event tickets issued by the nonprofit. ' +
        'Chariot DAFpay initiates DAF grants tracked by a 10-digit Tracking ID until the DAF sponsor settles EFT or check funds. ' +
        'Recurring monthly or annual schedules and payment methods are managed on the rail holding the payment mandate (Every.org, Zeffy, Stripe, or the DAF sponsor) and reflected in Mind Light (/giving).',
    },
  ];
}

/** Build citable `RetrievedSource[]` anchors so `verifyTurn` admits grounded donor/tax/boundary sentences. */
export function buildDonorPortalSources(): RetrievedSource[] {
  return buildDonorAnchorSpecs().map((spec) => ({
    label: 'donor_portal',
    snippet: spec.snippet,
    citation: {
      kind: 'aggregate',
      read: spec.read,
      sourceClass: 'official',
    },
  }));
}

/** Serialize the donor statutory, rail, and boundary reference block for prompt context. */
export function serializeDonorPortalGrounding(): string {
  const specs = buildDonorAnchorSpecs();
  const lines = specs.map((spec) => `- ${spec.snippet} (cite as [aggregate:${spec.read}])`);
  return [
    'Donor Portal statutory, rail, and scope reference (cite each rule using its [aggregate:...] marker or published pack clause such as [US:receipting.quid_pro_quo_disclosure@1]):',
    ...lines,
  ].join('\n');
}
