/**
 * Phil grant_live_scan WRITE-BACK I/O shapes + pure logic (Edge / Deno runtime).
 *
 * Engine 2 of grant discovery: the pure, network-free surface that turns a
 * web-verified live-scan survivor into a GOVERNED enqueue payload for the
 * `grant_sync_queue` (the queue the `grant-worker` drains for full NOFO
 * enrichment). Kept in its own file so `grantLiveScan.io.ts` stays under the
 * modularity cap and the SCAN (read) logic and the WRITE-BACK logic never blur.
 *
 * Split cleanly from the scan:
 *   - The write is gated by a SECOND flag (`PHIL_GRANT_LIVE_SCAN_WRITE_ENABLED`,
 *     DEFAULT OFF) so scan-only and scan-and-write stage independently. The
 *     master `PHIL_GRANT_LIVE_SCAN_ENABLED` still gates the scan itself.
 *   - Discovered rows are ENQUEUED (never direct-inserted) so the existing
 *     worker path owns enrichment + dedupe. Each item carries the application
 *     URL, title, funder, deadline, and the web citation, plus the discovering
 *     `nonprofitId` and a clearly-labeled `source` (`phil_live_scan`) so the
 *     find is attributable and never silently pollutes the curated corpus.
 *
 * Everything here is pure (no Deno, no DB, no fetch). The skill body carries the
 * items on the draft's `draftAction`; `commit()` hands them to the port. No
 * `any`. No em dashes.
 */

import type { VerifiedLiveScanRow } from './grantLiveScan.io.ts';

/**
 * Server-side write-back flag (NOT a secret, never VITE_-prefixed). Default OFF.
 * Gates ONLY the enqueue; with it off, `commit()` is a byte-identical no-op and
 * the scan still returns its read answer.
 */
export const GRANT_LIVE_SCAN_WRITE_FLAG = 'PHIL_GRANT_LIVE_SCAN_WRITE_ENABLED';

/** Env getter twin (mirrors grantLiveScan.io's LiveScanEnvGetter; no cross-import needed). */
export type WritebackEnvGetter = (key: string) => string | undefined;

/** True only when the operator explicitly enabled the live-scan WRITE-BACK. */
export function isGrantLiveScanWriteEnabled(env: WritebackEnvGetter): boolean {
  const raw = env(GRANT_LIVE_SCAN_WRITE_FLAG)?.trim().toLowerCase() ?? '';
  return raw === '1' || raw === 'true' || raw === 'on';
}

/** The clearly-labeled source tag every enqueued discovery carries. */
export const PHIL_LIVE_SCAN_SOURCE = 'phil_live_scan';

/** The draftAction discriminator the skill stages and `commit()` reads back. */
export const GRANT_LIVE_SCAN_INGEST_KIND = 'grant_live_scan_ingest';

/** Hard bound on enqueue items (mirrors MAX_SCAN_ROWS; the survivors are already bounded). */
export const MAX_ENQUEUE_ITEMS = 8;

const APP_URL_MAX = 400;
const TITLE_MAX = 160;
const FUNDER_MAX = 120;
const DEADLINE_MAX = 60;
const CITATION_URL_MAX = 400;

function boundText(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length <= max ? trimmed : trimmed.slice(0, max);
}

/**
 * One discovery ready to enqueue: the verified application URL (the worker's
 * `source_url`), the display fields carried for provenance, the discovering
 * org, and the source label. The port maps this onto a `grant_sync_queue` row.
 */
export interface DiscoveryEnqueueItem {
  nonprofitId: string;
  source: string;
  applicationUrl: string;
  title: string;
  funderName: string;
  deadline: string;
  citationUrl: string;
}

/** The staged draftAction the skill carries from `run()` to `commit()`. */
export interface DiscoveryDraftAction {
  kind: typeof GRANT_LIVE_SCAN_INGEST_KIND;
  nonprofitId: string;
  source: string;
  items: DiscoveryEnqueueItem[];
}

/** Read the web citation's url when present, else fall back to the application url. */
function citationUrlOf(row: VerifiedLiveScanRow): string {
  return row.webCitation.kind === 'web' ? row.webCitation.url : row.applicationUrl;
}

/**
 * Map fresh, web-verified survivors onto bounded enqueue items. Pure, order
 * preserved, capped at MAX_ENQUEUE_ITEMS. Skips any row without a usable
 * application URL (defensive; verification already required one).
 */
export function buildDiscoveryItems(
  nonprofitId: string,
  rows: readonly VerifiedLiveScanRow[],
): DiscoveryEnqueueItem[] {
  const org = nonprofitId.trim();
  const items: DiscoveryEnqueueItem[] = [];
  for (const row of rows) {
    const applicationUrl = boundText(row.applicationUrl, APP_URL_MAX);
    if (org.length === 0 || applicationUrl.length === 0) continue;
    items.push({
      nonprofitId: org,
      source: PHIL_LIVE_SCAN_SOURCE,
      applicationUrl,
      title: boundText(row.title, TITLE_MAX),
      funderName: boundText(row.funderName, FUNDER_MAX),
      deadline: boundText(row.deadline, DEADLINE_MAX),
      citationUrl: boundText(citationUrlOf(row), CITATION_URL_MAX),
    });
    if (items.length >= MAX_ENQUEUE_ITEMS) break;
  }
  return items;
}

/**
 * Build the staged draftAction the skill attaches to the draft. Returns null
 * when there is nothing to enqueue (so an all-known / empty scan stages
 * nothing and the write-off path stays byte-identical).
 */
export function buildDiscoveryDraftAction(
  nonprofitId: string,
  rows: readonly VerifiedLiveScanRow[],
): DiscoveryDraftAction | null {
  const items = buildDiscoveryItems(nonprofitId, rows);
  if (items.length === 0) return null;
  return {
    kind: GRANT_LIVE_SCAN_INGEST_KIND,
    nonprofitId: nonprofitId.trim(),
    source: PHIL_LIVE_SCAN_SOURCE,
    items,
  };
}

function readString(source: Record<string, unknown>, key: string): string {
  const value = source[key];
  return typeof value === 'string' ? value : '';
}

/**
 * Defensively parse a staged discovery draftAction back into typed items. Used
 * by `commit()`. Returns null unless the discriminator matches and at least one
 * well-formed item survives. Never throws, never returns an unbounded list.
 */
export function parseDiscoveryDraftAction(
  draftAction: Record<string, unknown> | null | undefined,
): DiscoveryDraftAction | null {
  if (!draftAction || draftAction.kind !== GRANT_LIVE_SCAN_INGEST_KIND) return null;
  const nonprofitId = readString(draftAction, 'nonprofitId').trim();
  if (nonprofitId.length === 0) return null;
  const rawItems = draftAction.items;
  if (!Array.isArray(rawItems)) return null;

  const items: DiscoveryEnqueueItem[] = [];
  for (const entry of rawItems) {
    if (typeof entry !== 'object' || entry === null) continue;
    const obj = entry as Record<string, unknown>;
    const applicationUrl = boundText(readString(obj, 'applicationUrl'), APP_URL_MAX);
    if (applicationUrl.length === 0) continue;
    items.push({
      nonprofitId,
      source: PHIL_LIVE_SCAN_SOURCE,
      applicationUrl,
      title: boundText(readString(obj, 'title'), TITLE_MAX),
      funderName: boundText(readString(obj, 'funderName'), FUNDER_MAX),
      deadline: boundText(readString(obj, 'deadline'), DEADLINE_MAX),
      citationUrl: boundText(readString(obj, 'citationUrl'), CITATION_URL_MAX),
    });
    if (items.length >= MAX_ENQUEUE_ITEMS) break;
  }
  if (items.length === 0) return null;
  return { kind: GRANT_LIVE_SCAN_INGEST_KIND, nonprofitId, source: PHIL_LIVE_SCAN_SOURCE, items };
}
