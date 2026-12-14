/**
 * Phil's compliance READ: the obligation engine's verdicts for this organization.
 *
 * CA-011 in COMPLIANCE_AUTOMATION_BUILD_PLAN.md names four verbs. Only
 * `get_compliance_posture` is computable today: `list_compliance_findings`
 * needs a typed citation to an evaluation receipt (CA-005, not built), and
 * `get_compliance_work_item` / `list_compliance_changes` need compliance work
 * items and receipt history (CA-007, CA-005). Shipping those names over
 * nothing would be the forged surface this engine exists to prevent.
 *
 * VERDICTS ARE DERIVED, NEVER GENERATED. The handler reads the organization's
 * records (`complianceSources.ts`) and runs `packages/compliance`, the same
 * engine the Compliance tab runs. Status, severity, due date, finding and
 * evidence are the engine's, passed through; nothing here writes a verdict,
 * and there is no 0-100 score. `unknown` stays `unknown`, and the payload says
 * which sources could not be read and which inputs are not wired at all, so
 * Phil can say what it could not evaluate instead of implying a pass.
 *
 * Bounded: the payload carries every count and the coverage for the full rule
 * set, then the obligations in the engine's own order (open ones first):
 * in full while a character budget lasts, then as id and status, and
 * names how many it left out. Read
 * only, tenant-scoped through the verified `ctx.nonprofitId`. Exported apart
 * from the write cluster. No `any`. No em dashes.
 *
 * ADMINS ONLY (decided 2026-09-22). The Compliance tab is `orgAdminOnly` in the
 * rail, and the evidence here can name paid board members, so the verb carries
 * the same rule, server side (`../../orgAdminRole.ts`). A non-admin gets an
 * honest answer, `ok: true` with `restricted: true`, the refusal text, and no
 * posture: never a thrown turn, and never `ok: false`, which the read-tool seam
 * would turn into a misleading "lookup was unavailable". The engine does not run
 * and no source is read for a non-admin.
 */

import {
  evaluateFiling,
  evaluateFundClassification,
  evaluateGovernance,
  evaluateRestrictedFunds,
  irsFilingRequirement,
  resolveFiscalYear,
  summarize,
  type ComplianceDomain,
  type CompliancePosture,
  type Obligation,
  type ObligationStatus,
} from '../../../../../packages/compliance/mod.ts';
import { readComplianceSources, type ComplianceSources } from './complianceSources.ts';
import { resolveOrgAdmin } from './orgAdminAccess.ts';
import type { Capability, CapabilityHandler } from './types.ts';

/**
 * Character budgets for the obligation rows, under the read-tool payload cap
 * (`PAYLOAD_JSON_MAX`, 6000). Full rows first; once those are spent, the rest
 * go as `{ id, status }` so a met rule is still visible as met.
 */
export const OBLIGATION_BUDGET_CHARS = 3600;
const COMPACT_BUDGET_CHARS = 1200;
/** Evidence lines kept per obligation. */
const MAX_EVIDENCE = 4;

const DOMAINS: readonly ComplianceDomain[] = [
  'filing',
  'governance',
  'financial-integrity',
  'restricted-funds',
  'verification',
];
const STATUS_FILTERS = ['all', 'open', 'unmet', 'at_risk', 'unknown', 'met'] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number];
const OPEN: ReadonlySet<ObligationStatus> = new Set(['unmet', 'at_risk', 'unknown']);

/**
 * Inputs the engine accepts but no source feeds yet, stated so the model never
 * reads their silence as a clean record. Same gaps as the Compliance tab.
 */
export const NOT_WIRED: readonly { input: string; effect: string }[] = [
  {
    input: 'filing history',
    effect: 'Past returns are not recorded anywhere yet, so missed-filing checks read unknown.',
  },
  {
    input: 'gross receipts and total assets',
    effect: 'No books total feeds the engine yet, so which Form 990 applies reads unknown.',
  },
];

/**
 * Runs the engine over already-read sources. Pure; exported for tests.
 *
 * The fiscal year comes from the IRS accounting period when the organization
 * has a BMF row, and from `fiscal_year_start_month` only as a fallback, because
 * that column is its default on every real row (CMP-1). The evidence names
 * which one was used. The IRS filing code decides whether a return is owed at
 * all (CMP-3). `toFilingInput` on the web resolves the same two facts.
 */
export function evaluatePosture(sources: ComplianceSources, asOf: Date): CompliancePosture {
  const org = sources.organization ?? {};
  const month = org.fiscal_year_start_month;
  const settingMonth =
    typeof month === 'number' && Number.isInteger(month) && month >= 1 && month <= 12
      ? month
      : null;
  const fiscal = resolveFiscalYear(sources.irs, settingMonth);
  const returnUrl = org.tax_form_990_url;
  return summarize(
    [
      ...evaluateFiling({
        fiscalYearStartMonth: fiscal.startMonth,
        fiscalYearSource: fiscal.source,
        irsFilingRequirement: irsFilingRequirement(sources.irs),
        grossReceipts: null,
        totalAssets: null,
        filings: null,
        publicReturnUrl: typeof returnUrl === 'string' && returnUrl.length > 0 ? returnUrl : null,
        asOf,
      }),
      ...evaluateGovernance({
        board: sources.board,
        compensatedEmails: sources.compensatedEmails,
        attestations: sources.attestations,
        asOf,
      }),
      ...evaluateRestrictedFunds({
        grants: sources.grants,
        allocations: sources.allocations,
        asOf,
      }),
      ...evaluateFundClassification({ funds: sources.funds, asOf }),
    ],
    asOf,
  );
}

/** One obligation as the model sees it: the engine's words, fewer fields. */
function toRow(o: Obligation): Record<string, unknown> {
  return {
    id: o.id,
    domain: o.domain,
    title: o.title,
    status: o.status,
    severity: o.severity,
    dueAt: o.dueAt,
    finding: o.finding,
    authority: { citation: o.authority.citation, url: o.authority.url },
    evidence: o.evidence.slice(0, MAX_EVIDENCE).map((e) => ({ label: e.label, value: e.value })),
    remedy: o.remedy ? o.remedy.label : null,
  };
}

function matches(o: Obligation, domain: ComplianceDomain | null, status: StatusFilter): boolean {
  if (domain && o.domain !== domain) return false;
  if (status === 'all') return true;
  if (status === 'open') return OPEN.has(o.status);
  return o.status === status;
}

/** Shapes the payload under the budget. Pure; exported for tests. */
export function shapePosture(
  posture: CompliancePosture,
  sources: ComplianceSources,
  domain: ComplianceDomain | null,
  status: StatusFilter,
): Record<string, unknown> {
  const selected = posture.obligations.filter((o) => matches(o, domain, status));
  const rows: Record<string, unknown>[] = [];
  let used = 0;
  let compactUsed = 0;
  for (const o of selected) {
    const full = toRow(o);
    const fullSize = JSON.stringify(full).length;
    if (compactUsed === 0 && used + fullSize <= OBLIGATION_BUDGET_CHARS) {
      rows.push(full);
      used += fullSize;
      continue;
    }
    const compact = { id: o.id, status: o.status };
    const compactSize = JSON.stringify(compact).length;
    if (compactUsed + compactSize > COMPACT_BUDGET_CHARS) break;
    rows.push(compact);
    compactUsed += compactSize;
  }
  return {
    evaluatedAt: posture.evaluatedAt,
    derivedBy: 'compliance engine (packages/compliance); not a model judgement',
    counts: posture.counts,
    coverage: posture.coverage,
    headlineSeverity: posture.headlineSeverity,
    filter: { domain, status },
    matched: selected.length,
    omitted: selected.length - rows.length,
    obligations: rows,
    unreadableSources: sources.reports
      .filter((r) => r.status !== 'read')
      .map((r) => ({ source: r.source, reason: r.status })),
    notWired: NOT_WIRED,
  };
}

/** What a non-admin is told, verbatim. Exported for tests. */
export const COMPLIANCE_ADMINS_ONLY_TEXT =
  'Compliance posture is visible to organization admins. Ask an admin, or open the ' +
  'Compliance tab if you have access.';

const getCompliancePostureHandler: CapabilityHandler = async (args, ctx) => {
  const nonprofitId = ctx.nonprofitId;
  if (!nonprofitId) return { ok: false, error: 'No organization in context' };
  const access = await resolveOrgAdmin(ctx);
  if (access === 'unknown') return { ok: false, error: 'Could not confirm organization role' };
  if (access === 'not_admin') {
    return {
      ok: true,
      data: {
        nonprofitId,
        restricted: true,
        visibleTo: 'organization admins',
        message: COMPLIANCE_ADMINS_ONLY_TEXT,
      },
    };
  }
  const domain =
    typeof args.domain === 'string' && DOMAINS.includes(args.domain as ComplianceDomain)
      ? (args.domain as ComplianceDomain)
      : null;
  const status =
    typeof args.status === 'string' && STATUS_FILTERS.includes(args.status as StatusFilter)
      ? (args.status as StatusFilter)
      : 'all';

  const sources = await readComplianceSources(ctx.db, nonprofitId);
  const posture = evaluatePosture(sources, new Date());
  return {
    ok: true,
    data: { nonprofitId, ...shapePosture(posture, sources, domain, status) },
    provenance: { source: 'compliance_engine', asOf: posture.evaluatedAt },
  };
};

const getCompliancePosture: Capability = {
  name: 'get_compliance_posture',
  description:
    "Run the compliance engine over this organization's own records and return its " +
    'verdicts: each obligation (annual return due date, board size and independence, ' +
    'term expiry, the five Form 990 Part VI written policies, restricted grant spending, ' +
    'fund net asset classification) with status met, at_risk, unmet, unknown or ' +
    'not_applicable, the severity, due date, the authority it rests on, and the evidence ' +
    'read. Also returns counts, coverage (how much could be judged), sources that could ' +
    'not be read and inputs not wired yet. Use for any compliance, 990, filing deadline, ' +
    'board governance or restricted-funds question. Report the statuses exactly as given: ' +
    'unknown means not evaluated, never a pass. There is no overall score; never invent one.',
  access: 'read',
  scope: 'workspace',
  domain: 'general',
  input: {
    type: 'object',
    properties: {
      domain: {
        type: 'string',
        description: 'Only obligations from this body of rules. Omit for all.',
        enum: [...DOMAINS],
      },
      status: {
        type: 'string',
        description:
          'Which obligations to list: all (default), open (unmet, at_risk and unknown), ' +
          'or one status. Counts always cover the full rule set.',
        enum: [...STATUS_FILTERS],
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description:
      'Engine-derived posture: counts, coverage, headline severity, obligations with ' +
      'evidence, unreadable sources and unwired inputs.',
    fields: {
      counts: { type: 'object' },
      coverage: { type: 'object' },
      obligations: { type: 'array' },
      unreadableSources: { type: 'array' },
      notWired: { type: 'array' },
    },
  },
  preconditions: { requiresAuth: true },
  handler: getCompliancePostureHandler,
  tags: ['compliance', 'governance', 'filing', 'restricted-money'],
};

/** The compliance reads. Never inside WRITE_CAPABILITIES. */
export const COMPLIANCE_READ_CAPABILITIES: readonly Capability[] = [getCompliancePosture];
