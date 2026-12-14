/**
 * Citations for the reads Phil could run but never cite (2026-10-11).
 *
 * The 2026-10-11 parity run against production passed 0 of 13 screen
 * questions: "How much have we received in donations?" and "How many grants do
 * we have open?" ran the right read (`get_giving_summary`,
 * `list_grant_applications`), returned the right figure, and abstained. Every
 * sentence drawn from those reads was stripped by `verifyTurn`, because the
 * reads produced only a coarse source (`citation: null`) and admission keeps a
 * sentence only when its marker resolves to an in-turn citation
 * (.claude/plans/2026-09-23-phil-refusal-gate/diagnosis.md, gates G1 and G2).
 *
 * Two things are minted here, both from the RLS-scoped payload the model read:
 *
 * - Row citations for the pipeline and ledger reads (`grant_application`,
 *   `fund`, `budget`), one per row carrying a real id, exactly like
 *   `CITABLE_ROW_SPECS` in readTools.ts. An id-less row is skipped, never forged.
 * - One `aggregate` citation per computed read, keyed by the read's name
 *   (`[aggregate:get_giving_summary]`, `[aggregate:run_computer_sandbox]`). Its
 *   snippet is the read's own scalar and computed values, and `aggregate` is a
 *   content-grounded kind (claimGrounding.ts), so figures cited to it must be
 *   returned by the read or derived arithmetically from cited source figures;
 *   invented numbers still strip. Nothing about uncited text changes.
 *
 * Domain fact, not a model fact: these are org records and server-computed
 * figures, and no model could get them admitted before. Pure; never throws.
 */

import { CONNECTOR_READ_CAPABILITY_NAMES } from '../../world-model/registry/connectorReadCapabilities.ts';
import type { PhilV3Citation } from '../citation.ts';
import type { RetrievedSource } from './types.ts';

/** Same shape as readTools.ts `CitableRowSpec`, so the two maps can be merged. */
export interface PipelineRowSpec {
  readonly rowsKey: string;
  readonly idField: string;
  readonly labelField: string;
  readonly build: (id: string) => PhilV3Citation;
}

/**
 * Row-addressable specs for the pipeline and ledger reads. Payload shapes:
 * `grantApplicationCapabilities.ts` (`applications[].id/name`) and
 * `financeLedgerReadCapabilities.ts` (`funds[].id/name`, `budgets[].id/name`).
 */
export const PIPELINE_ROW_SPECS: Readonly<Record<string, PipelineRowSpec>> = {
  list_grant_applications: {
    rowsKey: 'applications',
    idField: 'id',
    labelField: 'name',
    build: (applicationId) => ({ kind: 'grant_application', applicationId }),
  },
  list_funds: {
    rowsKey: 'funds',
    idField: 'id',
    labelField: 'name',
    build: (fundId) => ({ kind: 'fund', fundId }),
  },
  list_budgets: {
    rowsKey: 'budgets',
    idField: 'id',
    labelField: 'name',
    build: (budgetId) => ({ kind: 'budget', budgetId }),
  },
  list_my_donations: {
    rowsKey: 'donations',
    idField: 'id',
    labelField: 'summary',
    build: (donationId) => ({ kind: 'donation', donationId }),
  },
  list_my_tax_receipts: {
    rowsKey: 'receipts',
    idField: 'donationId',
    labelField: 'summary',
    build: (donationId) => ({ kind: 'donation', donationId }),
  },
  list_supported_org_updates: {
    rowsKey: 'programs',
    idField: 'id',
    labelField: 'summary',
    build: (programId) => ({ kind: 'program', programId }),
  },
};

/**
 * Reads whose payload carries server-computed figures a person asks for by
 * number: a giving total, an open-application total, a fund or budget figure,
 * a program total. Only these mint an `aggregate` citation; every other read
 * keeps whatever it minted before.
 */
export const AGGREGATE_READS: ReadonlySet<string> = new Set([
  'get_giving_summary',
  'get_compliance_posture',
  'get_integration_status',
  'read_connected_source',
  ...CONNECTOR_READ_CAPABILITY_NAMES,
  'connect_integration',
  'get_board_money_pack',
  'get_reporting_readiness',
  'get_program_cost_snapshot',
  'list_open_work_items',
  'get_program_surface_activity',
  'list_grant_applications',
  'list_funds',
  'list_budgets',
  'list_active_programs',
  'get_map_presence',
  'list_nearby_orgs',
  'list_open_grants',
  'list_awarded_grants',
  'list_grant_allocations',
  'list_coordination_loops',
  'get_program_detail',
  'list_program_artifacts',
  'list_program_campaigns',
  // The World Lens reads (WL-03): a figure Phil repeats about a country must be
  // one the publisher's row carried, so the readings are the evidence snippet.
  'world_indicator',
  'world_rank',
  'world_places_where',
  'world_who_works_here',
  // Donor Portal reads: server-computed portfolio totals, tax buckets, and giving links.
  'list_my_donations',
  'list_my_tax_receipts',
  'list_supported_org_updates',
  'prepare_giving_link',
  // Deterministic calculator and sandbox reads: computed numeric outputs and inputs.
  'run_computer_sandbox',
  // The flag-gated thread reads (T24). The digest and who-can tools mint their
  // own aggregate source; the teammate read is a registry read, so its counts
  // and entries become citable here. Offered only while each org flag is on.
  'get_activity_digest',
  'get_teammate_activity',
  'who_can_do',
]);

/**
 * Bounds on the aggregate snippet. Past the cap a figure is absent, so it
 * strips (fails closed). `depth` is the floor that reaches the deepest
 * figure-bearing objects the reads return: `list_budgets` nests each line-item
 * object at depth 4 (`data -> budgets -> budget -> lineItems -> line-item`),
 * so the cap must exceed 4 or `plannedAmount` and `category` never reach the
 * snippet and a correct line-item sentence strips as `not_in_source`.
 */
const AGGREGATE_CAPS = { snippetChars: 4000, arrayItems: 25, depth: 5, stringChars: 240 } as const;

/** An id is a key, not a figure: `id`, `nonprofitId`, `programIds`. */
function isIdKey(key: string): boolean {
  return key === 'id' || /Ids?$/.test(key);
}

/**
 * Render a payload value as `key: value` text with no array indices, so the
 * only numerals in the snippet are values the read returned. Ids, nulls and
 * over-long strings are left out.
 */
function render(value: unknown, depth: number): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  if (typeof value === 'string') {
    const text = value.trim();
    return text.length > 0 && text.length <= AGGREGATE_CAPS.stringChars ? text : '';
  }
  if (depth >= AGGREGATE_CAPS.depth) return '';
  if (Array.isArray(value)) {
    return value
      .slice(0, AGGREGATE_CAPS.arrayItems)
      .map((item) => render(item, depth + 1))
      .filter((part) => part.length > 0)
      .map((part) => `(${part})`)
      .join('; ');
  }
  if (typeof value === 'object') {
    const parts: string[] = [];
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      if (isIdKey(key)) continue;
      const text = render(inner, depth + 1);
      if (text.length > 0) parts.push(`${key}: ${text}`);
    }
    return parts.join(', ');
  }
  return '';
}

/**
 * The `aggregate` source for a computed read, or null when the read is not one
 * of `AGGREGATE_READS` or returned nothing renderable. The snippet IS the
 * evidence a cited figure is checked against.
 */
export function aggregateSource(
  capabilityName: string,
  data: Record<string, unknown>,
): RetrievedSource | null {
  if (!AGGREGATE_READS.has(capabilityName)) return null;
  const body = render(data, 0);
  if (body.length === 0) return null;
  const snippet = `${capabilityName}: ${body}`.slice(0, AGGREGATE_CAPS.snippetChars);
  return { label: capabilityName, snippet, citation: { kind: 'aggregate', read: capabilityName } };
}
