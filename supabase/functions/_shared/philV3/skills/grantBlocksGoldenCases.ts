/**
 * Phil grants typed-block golden fixtures (Edge / Deno runtime).
 *
 * Pure data fixtures the Deno suite replays through `composeGrantBlocks` and the
 * REAL `PhilCore.turn` (mirrors the `grantReviewGoldenCases.ts` / grant-search
 * golden pattern). No I/O, no provider, no DB, no `any`. No em dashes.
 *
 * The cases exercise every branch the composer + the shape contract care about:
 *   - `fullData`      : fits + a non-empty pipeline + a citable top match -> the
 *                       full contract set [metric, table, card].
 *   - `pipelineNull`  : fits but no pipeline snapshot -> [table, card]; the metric
 *                       is stripped (never fabricated) with no open-grant data.
 *   - `topFitUncitable`: fits whose top row has an empty opportunityId -> [metric,
 *                       table]; the card is stripped by validateCard (cite-or-strip).
 *   - `tableCap`      : 8 fits -> the table caps at 5 rows while the metric openCount
 *                       reflects the full pipeline (not the truncated table).
 *   - `noData`        : zero fits -> zero blocks (the skill still abstains upstream).
 */

import type { PhilV3Citation } from '../citation.ts';
import type { GrantSearchFit } from './grantSearch.io.ts';
import type { GrantPipelineSnapshot } from './grantBlocks.io.ts';

/** The single Ledger driver citation every grants block cites (mission row). */
export const LEDGER_CITATION: PhilV3Citation = {
  kind: 'ledger',
  table: 'nonprofit_mission',
  rowId: 'mission-1',
};

/** Build a fit with sensible defaults so a case only sets what it varies. */
export function makeFit(overrides: Partial<GrantSearchFit> = {}): GrantSearchFit {
  return {
    opportunityId: overrides.opportunityId ?? 'grant-1',
    title: overrides.title ?? 'Youth Impact Fund',
    funderName: overrides.funderName ?? 'Acme Foundation',
    fitScore: overrides.fitScore ?? 0.72,
    fitRationale:
      overrides.fitRationale ??
      'Matched to your mission serving youth in Pasadena; a strong fit by mission-embedding similarity.',
    blockers: overrides.blockers ?? [],
  };
}

/** A non-empty pipeline snapshot (six open grants, a near deadline, a summed ask). */
export const FULL_PIPELINE: GrantPipelineSnapshot = {
  openCount: 6,
  soonestDeadline: '2026-07-01',
  totalRequested: 125000,
};

/** One pure composer golden case: input plus the expected block kinds in order. */
export interface GrantBlocksGoldenCase {
  name: string;
  fits: GrantSearchFit[];
  pipeline: GrantPipelineSnapshot | null;
  ledgerCitation: PhilV3Citation;
  /** Expected ordered block kinds after compose + cite-or-strip. */
  expectedKinds: string[];
  /** Expected table row count (only asserted when a table is expected). */
  expectedTableRows?: number;
  /** Expected metric value string (only asserted when a metric is expected). */
  expectedMetricValue?: string;
}

/** The full set of composer golden cases. */
export const GRANT_BLOCKS_GOLDEN_CASES: GrantBlocksGoldenCase[] = [
  {
    name: 'fullData',
    fits: [
      makeFit(),
      makeFit({ opportunityId: 'grant-2', title: 'Arts Access Grant', fitScore: 0.55 }),
    ],
    pipeline: FULL_PIPELINE,
    ledgerCitation: LEDGER_CITATION,
    expectedKinds: ['metric', 'table', 'card'],
    expectedTableRows: 2,
    expectedMetricValue: '6',
  },
  {
    name: 'pipelineNull',
    fits: [makeFit()],
    pipeline: null,
    ledgerCitation: LEDGER_CITATION,
    expectedKinds: ['table', 'card'],
    expectedTableRows: 1,
  },
  {
    name: 'topFitUncitable',
    fits: [makeFit({ opportunityId: '' }), makeFit({ opportunityId: 'grant-3' })],
    pipeline: FULL_PIPELINE,
    ledgerCitation: LEDGER_CITATION,
    // The top fit has no citable opportunity id, so the card is stripped. The
    // metric still cites the SECOND fit (which is citable), so it survives.
    expectedKinds: ['metric', 'table'],
    expectedTableRows: 2,
    expectedMetricValue: '6',
  },
  {
    name: 'tableCap',
    fits: Array.from({ length: 8 }, (_v, i) =>
      makeFit({
        opportunityId: `grant-${i + 1}`,
        title: `Grant ${i + 1}`,
        fitScore: 0.9 - i * 0.05,
      }),
    ),
    pipeline: FULL_PIPELINE,
    ledgerCitation: LEDGER_CITATION,
    expectedKinds: ['metric', 'table', 'card'],
    expectedTableRows: 5,
    expectedMetricValue: '6',
  },
  {
    name: 'noData',
    fits: [],
    pipeline: null,
    ledgerCitation: LEDGER_CITATION,
    expectedKinds: [],
  },
];
