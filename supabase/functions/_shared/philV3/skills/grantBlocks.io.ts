/**
 * Phil grants typed-block composer (Edge / Deno runtime).
 *
 * The REFERENCE WS2 category seam: a pure, no-I/O module that maps a typed
 * grants result (mission-embedding fits + an optional open-grant pipeline
 * snapshot + the single Ledger driver citation `grant_search` already builds)
 * into the contract's ordered `PhilV3Block[]`:
 *   1. `metric` - the open-grant pipeline count + next deadline (coarse framing,
 *      carried with the fit `opportunity` citations so it is cite-or-strip valid).
 *   2. `table`  - the top matching grant opportunities (grounded in the Ledger).
 *   3. `card`   - the single top match as a `grant_match` proposal (no action).
 *
 * Every candidate block runs through the existing `validateBlock` / `boundBlocks`
 * cite-or-strip + BLOCK_CAPS path in `../blocks.io.ts` before it is returned, so
 * a block whose factual content cannot carry an allowed-kind citation is DROPPED
 * (absent, never present-and-uncited) in exactly one place. This is the clean
 * template every other WS2 category copies as `<category>Blocks.io.ts`.
 *
 * Per the grants contract (`answerContracts.mjs`, `citationPolicy:
 * 'all-claim-blocks'`) every emitted metric / table / card MUST carry >= 1 valid
 * citation. The metric therefore cites the matched `opportunity` rows (its
 * pipeline COUNT is coarse framing, but the open opportunities it addresses are
 * row-citable); if there are none it emits no metric at all rather than an
 * uncited one. The card cites the `program` Ledger driver plus its own
 * `opportunity` row.
 *
 * NO I/O, NO provider, NO DB, NO cross-runtime import, NO `any`, NO em dashes.
 */

import { boundBlocks, validateBlock } from '../blocks.io.ts';
import type {
  PhilV3Block,
  PhilV3CardBlock,
  PhilV3MetricBlock,
  PhilV3TableBlock,
} from '../blocks.io.ts';
import type { PhilV3Card } from '../cards.io.ts';
import type { PhilV3Citation } from '../citation.ts';
import type { GrantSearchFit } from './grantSearch.io.ts';
import { namedBlockerLabels } from './grantSearch.io.ts';
import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';
import { TASK_ACTION_SCHEMA_VERSION } from '../../lam/taskActionVersion.ts';

/**
 * The door on the top-match card. `read_only` by construction, so the client
 * renders it as the quiet "Open in Grants" control rather than folding it into
 * Apply, and runs it through `runNavigateOnly` where the closed catalog and the
 * workspace `allowedTabs` are re-checked.
 *
 * Target is the Grants workspace itself, not `grants:applications`: a matched
 * opportunity is not yet an application, and the Trail board would land the
 * reader on a set that does not contain the grant the card is about. When
 * record-level focus ships this becomes a focus on `opportunityId`.
 */
function openInGrantsAction(): TaskActionV1 {
  return {
    taskActionVersion: TASK_ACTION_SCHEMA_VERSION,
    stepIndex: 0,
    intent: 'Open in Grants',
    actionKind: 'navigate',
    target: 'grants',
    args: { label: 'Open in Grants' },
    risk: 'read_only',
  };
}

/** Max fit rows the open-grants table renders (the pilot cap, preserved to avoid a client regression). */
const TABLE_ROW_CAP = 5;

/**
 * A coarse snapshot of the org's open-grant pipeline, matching the
 * `list_open_grants` catalog handler's table / status filter so the two never
 * drift. Empty-safe: no open grants yields a zero snapshot and the metric block
 * is STRIPPED, not fabricated.
 */
export interface GrantPipelineSnapshot {
  /** Count of open-status `nonprofit_grants` rows. */
  openCount: number;
  /** Pre-formatted display date of the soonest open-grant deadline, or null. */
  soonestDeadline: string | null;
  /** Sum of `amount_requested` across the open grants (whole dollars). */
  totalRequested: number;
}

/** The typed input the composer maps into blocks. Pure data; no I/O reference. */
export interface GrantBlockInput {
  /** Ranked mission-embedding fits from the existing `grant_search` result. */
  fits: GrantSearchFit[];
  /** Open-grant pipeline snapshot from the `list_open_grants` read; null when unavailable. */
  pipeline: GrantPipelineSnapshot | null;
  /** The single Ledger driver citation `grant_search` already builds (the `program`/mission driver). */
  ledgerCitation: PhilV3Citation;
}

/** The `opportunity` citation for one fit; `field` names the matched column. */
function opportunityCitation(fit: GrantSearchFit): PhilV3Citation {
  return { kind: 'opportunity', opportunityId: fit.opportunityId, field: 'embedding' };
}

/** True for a fit that carries a non-empty, row-citable opportunity id. */
function isCitableFit(fit: GrantSearchFit): boolean {
  return typeof fit.opportunityId === 'string' && fit.opportunityId.trim().length > 0;
}

/** Format a whole-dollar amount without a currency library. Pure. */
function formatDollars(amount: number): string {
  const safe = Number.isFinite(amount) && amount > 0 ? Math.round(amount) : 0;
  return safe.toLocaleString('en-US');
}

/**
 * Build the open-grant pipeline metric. It states the COUNT and next deadline
 * (coarse framing from `list_open_grants`) and carries the fit `opportunity`
 * citations as its provenance (the open opportunities it addresses ARE
 * row-citable). Returns null (so the caller emits no metric) when there is no
 * pipeline, the pipeline is empty, or no fit is citable, so it is never
 * present-and-uncited.
 */
export function buildPipelineMetric(input: GrantBlockInput): PhilV3MetricBlock | null {
  const { pipeline, fits } = input;
  if (!pipeline || pipeline.openCount <= 0) return null;

  const citations = fits.filter(isCitableFit).map(opportunityCitation);
  if (citations.length === 0) return null;

  const captionParts: string[] = [];
  if (pipeline.soonestDeadline) captionParts.push(`Next deadline ${pipeline.soonestDeadline}.`);
  if (pipeline.totalRequested > 0) {
    captionParts.push(`$${formatDollars(pipeline.totalRequested)} requested.`);
  }

  const metric: PhilV3MetricBlock = {
    kind: 'metric',
    label: 'Open grant pipeline',
    value: String(pipeline.openCount),
    unit: 'grants',
    citations,
  };
  if (captionParts.length > 0) metric.caption = captionParts.join(' ');
  return metric;
}

/**
 * Build the open-grants table from the top fits (capped at TABLE_ROW_CAP rows,
 * the pilot behavior). Cites the single Ledger driver. Returns null when there
 * is no fit to list.
 */
export function buildOpenGrantsTable(input: GrantBlockInput): PhilV3TableBlock | null {
  const rows: string[][] = input.fits
    .slice(0, TABLE_ROW_CAP)
    .map((fit) => [
      fit.title,
      fit.funderName,
      `${Math.round(fit.fitScore * 100)}%`,
      fit.fitRationale,
    ]);
  if (rows.length === 0) return null;

  return {
    kind: 'table',
    caption: `Top ${rows.length} matching grant opportunities (grounded in your mission ledger)`,
    columns: ['Title', 'Funder', 'Fit', 'Rationale'],
    rows,
    citations: [input.ledgerCitation],
  };
}

/**
 * Build the top-match card: a `grant_match` proposal wrapping the single best
 * fit. Its ONE action is a `read_only` navigation (no governed write is added
 * here). The eligibility field
 * surfaces the deterministic `hidden_requirements` blocker count `grant_search`
 * already derived (NOT the policy-engine job). Cites the `program` Ledger driver
 * plus the fit's own `opportunity` row. Returns null when there is no fit or the
 * top fit is not citable, so `validateCard` never has to strip it as uncited.
 */
export function buildTopMatchCard(input: GrantBlockInput): PhilV3CardBlock | null {
  const topFit = input.fits[0];
  if (!topFit || !isCitableFit(topFit)) return null;

  // NAMED, not counted. See `namedBlockerLabels`: a count is not something the
  // reader can act on, and the card and the prose must not disagree about the
  // same grant, so both render from the one helper.
  const named = namedBlockerLabels(topFit.blockers);
  const blockerNote = named === null ? 'No deal-breakers found' : `Confirm ${named}`;

  const card: PhilV3Card = {
    id: `grant_match_${topFit.opportunityId}`,
    kind: 'grant_match',
    title: topFit.title,
    summary: topFit.fitRationale,
    fields: [
      { key: 'funder', label: 'Funder', type: 'text', value: topFit.funderName },
      { key: 'fit', label: 'Fit', type: 'text', value: `${Math.round(topFit.fitScore * 100)}%` },
      { key: 'eligibility', label: 'Eligibility', type: 'text', value: blockerNote },
    ],
    actions: [openInGrantsAction()],
    citations: [input.ledgerCitation, opportunityCitation(topFit)],
  };

  return { kind: 'card', card };
}

/**
 * Compose the ordered grants block list: `[metric, table, card]` in that order,
 * each run through `validateBlock` (cite-or-strip + caps) and dropped if it
 * cannot be made valid, then the surviving list bounded by `boundBlocks`. A
 * category-honest empty input (no fits) yields `[]`; the skill still abstains via
 * its own path. This single function is the seam every other WS2 category
 * mirrors.
 */
export function composeGrantBlocks(input: GrantBlockInput): PhilV3Block[] {
  const candidates: PhilV3Block[] = [];

  const metric = buildPipelineMetric(input);
  if (metric) {
    const valid = validateBlock(metric);
    if (valid) candidates.push(valid);
  }

  const table = buildOpenGrantsTable(input);
  if (table) {
    const valid = validateBlock(table);
    if (valid) candidates.push(valid);
  }

  const card = buildTopMatchCard(input);
  if (card) {
    const valid = validateBlock(card);
    if (valid) candidates.push(valid);
  }

  return boundBlocks(candidates);
}
