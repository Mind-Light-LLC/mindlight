/**
 * What the product does and does not do, as the team knows it (Edge / Deno runtime).
 *
 * WHY THIS EXISTS. The surface registry tells Phil where things are and what he
 * may change. It cannot tell him the platform's EXTENTS: that there is no general
 * ledger, that California is the one state, that outside agents cannot read donor
 * records yet. Those facts lived only in product docs and code comments, so "can
 * Mind Light do X?" was answered from model priors. This is the closed list the
 * team stands behind, each line pointing at the repository source supporting it.
 *
 * RULES FOR AN ENTRY.
 *   - States what ships today, never a roadmap promise.
 *   - Names a source file that exists (test-enforced), so a stale line has
 *     an owner to check against.
 *   - Capability words only: no prices, quotas, model names or internal flags.
 *     Per-plan detail lives in `planEntitlements.ts`.
 *   - Changes only when the supporting source changes.
 *
 * Rendered as ONE static block, appended to the workspace guide behind
 * `PHIL_V3_PRODUCT_LIMITS_ENABLED` (default off). Static text, so the cached
 * system prefix stays cache-friendly; off, the guide is byte-identical.
 *
 * Pure constants and pure helpers. No I/O. No `any`. No em dashes.
 */

/** One fact about the product's extent. */
export interface ProductLimit {
  /** Stable id, for tests and for anyone grepping a transcript. */
  readonly id: string;
  /** The sentence Phil reads. Present tense, plain, about the product. */
  readonly statement: string;
  /** Repository path of the source supporting this fact. */
  readonly source: string;
}

const DEFINITION = 'docs/product/PRODUCT_DEFINITION.md';

export const PRODUCT_LIMITS: readonly ProductLimit[] = [
  {
    id: 'draft-not-execute',
    statement:
      'Phil drafts and stages; a named person approves every consequential action, and nothing executes from the model.',
    source: DEFINITION,
  },
  {
    id: 'no-money-movement',
    statement:
      'Phil never moves money, pays a bill, sends a payout, or changes a payout account, and never writes the Verification Score.',
    source: DEFINITION,
  },
  {
    id: 'jurisdiction',
    statement:
      'Compliance rules and deadlines cover the United States federal level and California only; other states and countries are not supported yet.',
    source: DEFINITION,
  },
  {
    id: 'finance-scope',
    statement:
      'Finance covers cash accounts, restricted funds, and grant spend, entered by hand, by CSV, or from a connected source. It is not a general ledger or accounting system.',
    source: DEFINITION,
  },
  {
    id: 'donor-import',
    statement:
      'Donor history comes in by CSV upload or a connected donor system; Phil does not scrape or invent giving records.',
    source: DEFINITION,
  },
  {
    id: 'programs-scope',
    statement:
      'Programs are entered by the organization and track counts served, not individual beneficiary case files.',
    source: DEFINITION,
  },
  {
    id: 'grant-submission',
    statement:
      'Phil can draft grant sections and stage a submission; a named person in the workspace approves before anything is marked submitted, and Phil never submits to a funder portal.',
    source: DEFINITION,
  },
  {
    id: 'agent-tasks',
    statement:
      'Standing tasks run at one of three levels set by the organization: Suggest (Phil drafts), Approve (a named approver releases it), or Auto (inside limits the organization set). Every level writes the same audit record.',
    source: DEFINITION,
  },
  {
    id: 'outside-agents',
    statement:
      "An organization's own outside agent can read its record and stage work through the Mind Light MCP server only after an owner or admin turns it on, and cannot read donor records yet.",
    source: DEFINITION,
  },
  {
    id: 'export',
    statement: 'An organization can export its own record at any time.',
    source: DEFINITION,
  },
  {
    id: 'donations-fee',
    statement: 'Mind Light takes no percentage of donations.',
    source: 'supabase/functions/stripe-api/index.ts',
  },
  {
    id: 'language',
    statement: 'The workspace is in English only.',
    source: DEFINITION,
  },
];

/** Hard ceiling on the rendered block, so this list cannot quietly grow the prefix. */
export const PRODUCT_LIMITS_MAX_CHARS = 2400 as const;

/**
 * The block appended to the workspace guide. Framed as product facts, like the
 * guide itself, so no citation marker is needed and org facts still need one.
 */
export function buildProductLimitsBlock(): string {
  return (
    'PRODUCT LIMITS (what Mind Light does and does not do today, as the team that builds it ' +
    'states it). Product facts, not organization data: state them plainly without citation ' +
    'markers. When asked whether the product can do something not covered here or in the ' +
    'workspace guide, say you are not sure it can rather than promising it.\n' +
    PRODUCT_LIMITS.map((limit) => `- ${limit.statement}`).join('\n')
  );
}

/** Env flag (DEFAULT OFF). Server-side routing flag, not a secret, never `VITE_`. */
export const PHIL_V3_PRODUCT_LIMITS_FLAG = 'PHIL_V3_PRODUCT_LIMITS_ENABLED' as const;

/** Env reader seam; tests inject a fake. */
export type EnvGetter = (key: string) => string | undefined;

/** Only an explicit `1` / `true` turns it on, matching the other dark Phil flags. */
export function isProductLimitsEnabled(env: EnvGetter): boolean {
  const raw = env(PHIL_V3_PRODUCT_LIMITS_FLAG)?.trim().toLowerCase();
  return raw === '1' || raw === 'true';
}
