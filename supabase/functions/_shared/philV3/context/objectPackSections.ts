/**
 * Cross-object context pack and intent-aware scorer for the context compiler.
 *
 * Emits org-scoped, individually ranked `ContextSection[]` slices across all
 * five roadmap objects (`donors`, `gifts`, `grants`, `funds`, `applications`)
 * alongside citable `[ledger:<table>:<id>]` `RetrievedSource`s keyed by
 * `sectionId` so `turnSetup` admits only surviving citations. Zero donor PII.
 */

import type { ContextSection } from './compiler.ts';
import type { RetrievedSource } from '../agent/types.ts';
import type { PhilV3LedgerTable } from '../citation.ts';
import type {
  PerceiveDonorSummary,
  PerceiveGrantAward,
  PerceiveSnapshot,
} from '../skills/assist.io.ts';
import type { HydratedGrantApplication, PerceiveFund } from '../agent/baselineCrossPillar.ts';
import type { Donation } from '../../world-model/domain/donation.ts';

/** Roadmap object families ranked inside the cross-object context pack. */
export type ObjectPackKind = 'donors' | 'gifts' | 'grants' | 'funds' | 'applications';

/** A citable source tied to the specific `ContextSection` id that carries it. */
export interface ObjectPackSource {
  sectionId: string;
  source: RetrievedSource;
}

/** Compiled cross-object pack sections plus section-keyed retrieval sources. */
export interface ObjectContextPack {
  sections: ContextSection[];
  sources: ObjectPackSource[];
}

const SLICE_ITEM_LIMIT = 3;
const MAX_SCORE = 9.5;
const MIN_SCORE = 0.5;
const OVERFLOW_DECAY = 0.25;

const INTENT_RULES: Array<[RegExp, Partial<Record<ObjectPackKind, number>>]> = [
  [
    /\b(grant|grants|rfp|obligation|obligations|reporting|deadline|deadlines|award|awards|funder|funders|compliance|application|applications|cost categor\w*)\b/i,
    { applications: 6, grants: 6, funds: -1.3, gifts: -3.0, donors: -3.0 },
  ],
  [
    /\b(donor|donors|donat\w*|gift|gifts|fundrais\w*|steward\w*|retention|recurring|appeal|campaign|crm)\b/i,
    { donors: 6, gifts: 6, funds: -1.3, grants: -3.0, applications: -3.0 },
  ],
  [
    /\b(fund|funds|budget|budgets|balance|balances|financ\w*|restrict\w*|net asset\w*|accounting|cash|ledger|expense|audit|990)\b/i,
    { funds: 6, grants: 1.0, donors: -3.0, applications: -3.0 },
  ],
];

/** Score an object section kind against the current turn message (`> 0`). */
export function scoreObjectSectionForMessage(message: string, kind: ObjectPackKind): number {
  let score = 3.5;
  for (const [pattern, deltas] of INTENT_RULES) {
    if (pattern.test(message)) score += deltas[kind] ?? 0;
  }
  return Math.min(MAX_SCORE, Math.max(MIN_SCORE, Number(score.toFixed(2))));
}

const NOISE_TOKENS = new Set(['n/a', 'unknown', 'none listed']);

function cleanField(value: string | null | undefined): string {
  if (typeof value !== 'string') return '';
  const cleaned = value.replace(/\r?\n/g, ' ').replace(/\|/g, '\\|').trim();
  return !cleaned || NOISE_TOKENS.has(cleaned.toLowerCase()) ? '' : cleaned;
}

function fmtMoney(amount: number | null | undefined, currency?: string): string {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return '';
  const num =
    Math.abs(amount % 1) < 0.005
      ? Math.round(amount).toLocaleString('en-US')
      : amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const code = currency && currency.toUpperCase() !== 'USD' ? ` ${currency.toUpperCase()}` : '';
  return `$${num}${code}`;
}

function fmtDate(value: string | null | undefined): string {
  const cleaned = cleanField(value);
  if (!cleaned) return '';
  return cleaned.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(cleaned)
    ? cleaned.slice(0, 10)
    : cleaned;
}

function fmtPeriod(start: string | null | undefined, end: string | null | undefined): string {
  const s = fmtDate(start);
  const e = fmtDate(end);
  if (s && e) return `${s}..${e}`;
  return s ? `from ${s}` : e ? `until ${e}` : '';
}

interface PackRowItem {
  ownerOrgId: string | null;
  cells: ReadonlyArray<readonly [string, string]>;
  table: string;
  rowId: string;
  label: string;
}

function formatDonorItem(d: PerceiveDonorSummary): PackRowItem {
  const type = cleanField(d.donorType);
  return {
    ownerOrgId: null,
    cells: [
      ['type', type],
      ['totalGiven', fmtMoney(d.totalGiven)],
      ['giftCount', d.giftCount != null ? String(d.giftCount) : ''],
      ['firstGift', fmtDate(d.firstGiftDate)],
      ['lastGift', fmtDate(d.lastGiftDate)],
    ],
    table: 'crm_contacts',
    rowId: d.id,
    label: `Donor${type ? ` (${type})` : ''} ${d.id.slice(0, 8)}`,
  };
}

function formatGiftItem(g: Donation): PackRowItem {
  const dt = fmtDate(g.receivedAt ?? g.createdAt);
  const amt = fmtMoney(g.amount, g.currency);
  return {
    ownerOrgId: g.nonprofitId || null,
    cells: [
      ['amount', amt],
      ['type', cleanField(g.type)],
      ['status', cleanField(g.status)],
      ['date', dt],
      ['restricted', g.isRestricted ? 'yes' : 'no'],
    ],
    table: 'donations',
    rowId: g.id,
    label: `Gift ${amt || g.id.slice(0, 8)}${dt ? ` (${dt})` : ''}`,
  };
}

function formatGrantItem(g: PerceiveGrantAward): PackRowItem {
  const title = cleanField(g.title) || 'Untitled grant';
  const funder = cleanField(g.funderName);
  const costs =
    g.allowedCostCategories.length > 0 ? cleanField(g.allowedCostCategories.join(', ')) : '';
  return {
    ownerOrgId: null,
    cells: [
      ['title', title],
      ['funder', funder],
      ['status', cleanField(g.status)],
      ['requested', fmtMoney(g.amountRequested)],
      ['deadline', fmtDate(g.deadline)],
      ['period', fmtPeriod(g.projectPeriodStart, g.projectPeriodEnd)],
      ['allowedCosts', costs],
      ['reporting', cleanField(g.reportingRequirementsSummary)],
    ],
    table: 'nonprofit_grants',
    rowId: g.id,
    label: funder ? `Grant: ${title} (${funder})` : `Grant: ${title}`,
  };
}

function formatFundItem(f: PerceiveFund): PackRowItem {
  const name = cleanField(f.name) || f.id.slice(0, 8);
  const bal = fmtMoney(f.balance);
  return {
    ownerOrgId: null,
    cells: [
      ['name', name],
      ['type', cleanField(f.type)],
      ['balance', bal],
      ['status', cleanField(f.status)],
      ['netAsset', cleanField(f.netAssetClass)],
      ['restriction', cleanField(f.restrictionType)],
    ],
    table: 'nonprofit_funds',
    rowId: f.id,
    label: bal ? `Fund: ${name} (${bal})` : `Fund: ${name}`,
  };
}

function formatApplicationItem(a: HydratedGrantApplication): PackRowItem {
  const title = cleanField(a.title) || `Application ${a.id.slice(0, 8)}`;
  return {
    ownerOrgId: a.nonprofitId || null,
    cells: [
      ['title', title],
      ['funder', cleanField(a.funderName)],
      ['status', cleanField(a.status)],
      ['requested', fmtMoney(a.amountRequested)],
      ['awarded', fmtMoney(a.amountAwarded)],
      ['deadline', fmtDate(a.deadline)],
      ['submitted', fmtDate(a.submittedAt)],
      ['decision', fmtDate(a.decisionDate)],
      ['reminder', fmtDate(a.reminderDate)],
    ],
    table: 'nonprofit_grant_applications',
    rowId: a.id,
    label: `Grant application: ${title}`,
  };
}

function cellOf(item: PackRowItem, col: string): string {
  for (const [key, value] of item.cells) {
    if (key === col) return value;
  }
  return '';
}

function renderChunkTable(
  heading: string,
  chunk: readonly PackRowItem[],
): {
  content: string;
  lines: string[];
} {
  const cols: string[] = [];
  const seen = new Set<string>();
  for (const item of chunk) {
    for (const [key] of item.cells) {
      if (seen.has(key)) continue;
      seen.add(key);
      if (chunk.some((candidate) => cellOf(candidate, key) !== '')) cols.push(key);
    }
  }
  const lines = chunk.map((item) => {
    const cite = `[ledger:${item.table}:${item.rowId}]`;
    return [...cols.map((col) => cellOf(item, col)), cite].join(' | ');
  });
  return {
    content: `${heading} (${[...cols, 'cite'].join(' | ')}):\n${lines.join('\n')}`,
    lines,
  };
}

function mapRows<T extends { id: string }>(
  rows: ReadonlyArray<T> | undefined,
  fn: (row: T) => PackRowItem,
): PackRowItem[] {
  return (rows ?? []).filter((r) => r.id.length > 0).map(fn);
}

function appendKindSlices(
  pack: ObjectContextPack,
  kind: ObjectPackKind,
  heading: string,
  items: PackRowItem[],
  message: string,
  orgId: string,
): void {
  if (items.length === 0) return;
  const baseValue = scoreObjectSectionForMessage(message, kind);
  const byOrg = new Map<string, PackRowItem[]>();
  for (const item of items) {
    const owner = item.ownerOrgId || orgId;
    const list = byOrg.get(owner) ?? [];
    list.push(item);
    byOrg.set(owner, list);
  }
  for (const [ownerOrgId, orgItems] of byOrg.entries()) {
    const tag = ownerOrgId === orgId ? '' : `:foreign:${ownerOrgId}`;
    for (let i = 0; i < orgItems.length; i += SLICE_ITEM_LIMIT) {
      const idx = Math.floor(i / SLICE_ITEM_LIMIT);
      const chunk = orgItems.slice(i, i + SLICE_ITEM_LIMIT);
      const sectionId = idx === 0 ? `pack:${kind}${tag}` : `pack:${kind}${tag}:overflow:${idx}`;
      const value =
        idx === 0
          ? baseValue
          : Math.max(0.25, Number((baseValue * Math.pow(OVERFLOW_DECAY, idx)).toFixed(2)));
      const sliceHeading = idx === 0 ? heading : `${heading} (more ${idx + 1})`;
      const rendered = renderChunkTable(sliceHeading, chunk);
      pack.sections.push({
        id: sectionId,
        kind,
        required: false,
        orgId: ownerOrgId,
        visibility: 'org',
        value,
        content: rendered.content,
      });
      for (let r = 0; r < chunk.length; r += 1) {
        const item = chunk[r];
        pack.sources.push({
          sectionId,
          source: {
            citation: { kind: 'ledger', table: item.table as PhilV3LedgerTable, rowId: item.rowId },
            label: item.label,
            snippet: rendered.lines[r],
          },
        });
      }
    }
  }
}

/**
 * Build org-scoped, intent-scored cross-object `ContextSection[]` slices and
 * matching section-keyed citations across all five roadmap objects.
 */
export function buildObjectContextPack(
  baseline: PerceiveSnapshot,
  message: string,
  orgId: string,
): ObjectContextPack {
  const pack: ObjectContextPack = { sections: [], sources: [] };
  const safeOrg = orgId.trim() || 'unknown';
  const groups: Array<[ObjectPackKind, string, PackRowItem[]]> = [
    ['donors', 'OBJECT PACK - DONORS (NON-PII)', mapRows(baseline.donors, formatDonorItem)],
    ['gifts', 'OBJECT PACK - GIFTS', mapRows(baseline.snapshot.donations, formatGiftItem)],
    [
      'grants',
      'OBJECT PACK - GRANT AWARDS AND OBLIGATIONS',
      mapRows(baseline.grants, formatGrantItem),
    ],
    ['funds', 'OBJECT PACK - FUNDS', mapRows(baseline.funds, formatFundItem)],
    [
      'applications',
      'OBJECT PACK - GRANT APPLICATIONS',
      mapRows(baseline.snapshot.grantApplications, (a) =>
        formatApplicationItem(a as HydratedGrantApplication),
      ),
    ],
  ];
  for (const [kind, heading, items] of groups)
    appendKindSlices(pack, kind, heading, items, message, safeOrg);
  return pack;
}
