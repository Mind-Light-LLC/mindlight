/**
 * Deterministic Recommended order for Connect your tools.
 *
 * Reads the nonprofit record the caller already has. No model call, no
 * database query. Unknown fields are skipped. Planned tools and tools that
 * cannot sync stay off this list; they remain under Browse.
 */

import type { ConnectorSpec, ConnectorType } from '@config/integrations/catalog';
import { orgLocalDate } from '@lib/orgLocalDate';

export const RECOMMENDED_CAP = 8;

const SMALL_REVENUE_UNDER = 500_000;

const LARGER_SCALES = new Set([
  'regional',
  'national',
  'global',
  'international',
  'statewide',
  'multi-site',
]);

const SMALL_SCALES = new Set(['local', 'neighborhood', 'city']);

const YOUTH_HUMAN_NTEE = new Set(['O', 'P']);
const ARTS_FUNDRAISING_NTEE = new Set(['A', 'T']);
const FOOD_NTEE = new Set(['K']);

const BOOKS_KEYS = ['quickbooks', 'financialedge'] as const;
const CRM_LARGER_KEYS = ['bloomerang', 'littlegreenlight'] as const;

export interface NonprofitConnectSignals {
  nteeCode?: string | null;
  /** Positive dollars. Zero and blank are unknown, not a small shop. */
  revenue?: number | null;
  operatingScale?: string | null;
  programCount?: number | null;
  /** Deadlines still ahead. A grant count with no dates is not this. */
  openGrantDeadlineCount?: number | null;
  giftCount?: number | null;
  volunteerCount?: number | null;
  /** Free text already on the record, such as the mission statement. */
  recordText?: string | null;
  googleWorkspaceConnected?: boolean | null;
}

export interface RankedConnector {
  key: string;
  reason: string;
}

interface Scored {
  key: string;
  score: number;
  reason: string;
}

export function isRecommendableConnector(spec: ConnectorSpec): boolean {
  return spec.status !== 'planned' && spec.connect === 'sync';
}

function nteeMajor(code: string | null | undefined): string | null {
  if (!code) return null;
  const letter = code.trim().toUpperCase().charAt(0);
  return /[A-Z]/.test(letter) ? letter : null;
}

function knownRevenue(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  return value;
}

function scaleBand(scale: string | null | undefined): 'small' | 'larger' | null {
  if (!scale || !scale.trim()) return null;
  const token = scale.trim().toLowerCase();
  if (LARGER_SCALES.has(token)) return 'larger';
  if (SMALL_SCALES.has(token)) return 'small';
  return null;
}

function knownCount(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  return Math.floor(value);
}

function namedBooks(text: string | null | undefined): 'financialedge' | 'xero' | null {
  if (!text) return null;
  const blob = text.toLowerCase();
  if (/\bfinancial edge\b|\bfe nxt\b/.test(blob)) return 'financialedge';
  if (/\bxero\b/.test(blob)) return 'xero';
  return null;
}

function byType(specs: readonly ConnectorSpec[]): Map<string, ConnectorSpec> {
  return new Map(specs.map((spec) => [spec.key, spec]));
}

function connectedTypes(
  specs: ReadonlyMap<string, ConnectorSpec>,
  connected: ReadonlySet<string>,
): Set<ConnectorType> {
  const types = new Set<ConnectorType>();
  for (const key of connected) {
    const spec = specs.get(key);
    if (spec) types.add(spec.type);
  }
  return types;
}

function firstEligible(
  keys: readonly string[],
  specs: ReadonlyMap<string, ConnectorSpec>,
  connected: ReadonlySet<string>,
): string | null {
  for (const key of keys) {
    if (connected.has(key)) continue;
    const spec = specs.get(key);
    if (spec && isRecommendableConnector(spec)) return key;
  }
  return null;
}

function firstEligibleOfType(
  type: ConnectorType,
  specs: readonly ConnectorSpec[],
  connected: ReadonlySet<string>,
): string | null {
  const keys = specs
    .filter(
      (spec) => spec.type === type && isRecommendableConnector(spec) && !connected.has(spec.key),
    )
    .map((spec) => spec.key)
    .sort();
  return keys[0] ?? null;
}

function consider(scored: Map<string, Scored>, key: string | null, score: number, reason: string) {
  if (!key) return;
  const prev = scored.get(key);
  if (!prev || score > prev.score) scored.set(key, { key, score, reason });
}

/**
 * Up to eight connectors, highest score first, then key. Each row has one reason.
 * Already-connected keys are omitted. The caller can still show them as status.
 */
export function rankConnectors(
  signals: NonprofitConnectSignals,
  specs: readonly ConnectorSpec[],
  connectedKeys: ReadonlySet<string>,
  cap: number = RECOMMENDED_CAP,
): RankedConnector[] {
  const byKey = byType(specs);
  const types = connectedTypes(byKey, connectedKeys);
  const scored = new Map<string, Scored>();
  const booksNamed = namedBooks(signals.recordText);
  const revenue = knownRevenue(signals.revenue);
  const scale = scaleBand(signals.operatingScale);
  const major = nteeMajor(signals.nteeCode);
  const programs = knownCount(signals.programCount);
  const openGrants = knownCount(signals.openGrantDeadlineCount);
  const gifts = knownCount(signals.giftCount);
  const volunteers = knownCount(signals.volunteerCount);
  const largerOrg = (revenue !== null && revenue >= SMALL_REVENUE_UNDER) || scale === 'larger';
  const smallOrg = !largerOrg && revenue !== null && revenue < SMALL_REVENUE_UNDER;

  const bankConnected = connectedKeys.has('plaid');
  const booksConnected =
    BOOKS_KEYS.some((key) => connectedKeys.has(key)) || connectedKeys.has('xero');
  if (!bankConnected) {
    consider(scored, firstEligible(['plaid'], byKey, connectedKeys), 100, 'No bank is connected.');
  }
  if (!booksConnected) {
    const booksKey =
      booksNamed === 'financialedge'
        ? firstEligible(['financialedge', 'quickbooks'], byKey, connectedKeys)
        : firstEligible(['quickbooks'], byKey, connectedKeys);
    const booksReason =
      booksNamed === 'financialedge' && booksKey === 'financialedge'
        ? 'The record names Financial Edge, and no books are connected.'
        : 'No books are connected.';
    consider(scored, booksKey, 95, booksReason);
  }

  if (gifts !== null && gifts > 0 && !types.has('crm')) {
    if (smallOrg) {
      consider(
        scored,
        firstEligible(['zeffy'], byKey, connectedKeys),
        80,
        'Gifts are on record, revenue is under $500,000, and no donor CRM is connected.',
      );
    } else if (largerOrg) {
      consider(
        scored,
        firstEligible(CRM_LARGER_KEYS, byKey, connectedKeys),
        80,
        'Gifts are on record, and the organization operates beyond one locality.',
      );
    }
  }

  if (major && YOUTH_HUMAN_NTEE.has(major) && !types.has('programs')) {
    const reason =
      programs !== null && programs > 0
        ? 'Youth programs are on record, and no case tool is connected.'
        : 'Youth or human services on the NTEE code, and no case tool is connected.';
    consider(scored, firstEligibleOfType('programs', specs, connectedKeys), 72, reason);
  }

  if (major && ARTS_FUNDRAISING_NTEE.has(major) && !types.has('marketing')) {
    consider(
      scored,
      firstEligibleOfType('marketing', specs, connectedKeys),
      70,
      'Arts or fundraising on the NTEE code, and no email tool is connected.',
    );
  }
  if (major && ARTS_FUNDRAISING_NTEE.has(major) && !types.has('events')) {
    consider(
      scored,
      firstEligibleOfType('events', specs, connectedKeys),
      68,
      'Arts or fundraising on the NTEE code, and no event tool is connected.',
    );
  }

  if (major && FOOD_NTEE.has(major) && !types.has('food')) {
    consider(
      scored,
      firstEligibleOfType('food', specs, connectedKeys),
      72,
      'Food programs on the NTEE code, and no pantry tool is connected.',
    );
  }

  if (openGrants !== null && openGrants > 0 && !types.has('grants')) {
    consider(
      scored,
      firstEligibleOfType('grants', specs, connectedKeys),
      75,
      'Open grant deadlines are on record, and no grant tool is connected.',
    );
  }

  if (volunteers !== null && volunteers > 0 && !types.has('volunteers')) {
    consider(
      scored,
      firstEligibleOfType('volunteers', specs, connectedKeys),
      65,
      'Volunteers are on record, and no volunteer tool is connected.',
    );
  }

  if (signals.googleWorkspaceConnected === true) {
    consider(
      scored,
      firstEligible(['spreadsheet'], byKey, connectedKeys),
      60,
      'Google Workspace is connected, and Sheets is not.',
    );
    consider(
      scored,
      firstEligible(['googleforms'], byKey, connectedKeys),
      59,
      'Google Workspace is connected, and Forms is not.',
    );
  }

  return [...scored.values()]
    .sort((a, b) => b.score - a.score || a.key.localeCompare(b.key))
    .slice(0, cap)
    .map(({ key, reason }) => ({ key, reason }));
}

function textOf(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function numberOf(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return null;
}

function countOf(value: unknown): number | null {
  if (Array.isArray(value)) return value.length;
  return numberOf(value);
}

/**
 * Open deadlines already on the org row. Missing dates are not treated as open.
 * `today` is `YYYY-MM-DD` so tests do not depend on the clock.
 */
export function countOpenGrantDeadlines(grants: unknown, today: string): number | null {
  if (!Array.isArray(grants)) return null;
  let open = 0;
  for (const row of grants) {
    if (!row || typeof row !== 'object') continue;
    const bag = row as { deadline?: unknown; due_date?: unknown; status?: unknown };
    const raw = textOf(bag.deadline) ?? textOf(bag.due_date);
    if (!raw) continue;
    const day = raw.slice(0, 10);
    if (day >= today) open += 1;
  }
  return open;
}

/** Map the workspace nonprofit object. Does not query Postgres. */
export function connectSignalsFromWorkspace(
  nonprofit: unknown,
  counts: { giftCount?: number; volunteerCount?: number; today?: string },
): NonprofitConnectSignals {
  if (!nonprofit || typeof nonprofit !== 'object') {
    return {
      giftCount: counts.giftCount,
      volunteerCount: counts.volunteerCount,
    };
  }
  const row = nonprofit as Record<string, unknown>;
  const revenue = numberOf(row.annual_revenue) ?? numberOf(row.revenue);
  const programs = countOf(row.programs) ?? numberOf(row.programs_count);
  const today = counts.today ?? orgLocalDate();
  const openFromRows = countOpenGrantDeadlines(row.grants, today);
  const recordText = [textOf(row.mission_statement), textOf(row.accounting_system)]
    .filter((part): part is string => Boolean(part))
    .join(' ');
  return {
    nteeCode: textOf(row.ntee_code),
    revenue,
    operatingScale: textOf(row.operating_scale),
    programCount: programs,
    openGrantDeadlineCount: openFromRows,
    giftCount: counts.giftCount,
    volunteerCount: counts.volunteerCount,
    recordText: recordText || null,
    googleWorkspaceConnected: row.google_workspace_connected === true,
  };
}
