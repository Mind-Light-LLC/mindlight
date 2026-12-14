/**
 * The cross-pillar block of the baseline context. Pure; no I/O, no DB, no model.
 *
 * WHY THIS EXISTS. `perceive` already loads 25 programs, 200 financial
 * transactions and 50 grant applications on every turn, and
 * `buildCrossPillarRollup` already derives revenue by source, grants by status,
 * and per-program spend against budget from those rows in memory. None of it
 * reached the model: `serializeBaseline` emitted org identity, three rollup
 * counts, and Mission Ledger text, and dropped the rest. The turn then paid for
 * the same rows a second time through a five-read budget, and a sixth read is
 * refused outright.
 *
 * So the most common planning question a nonprofit asks ("what should I do this
 * week?") needs grants, deadlines, finance, programs and events, which is more
 * reads than the budget allows, and Phil answered it from two or three and
 * sounded certain. The team already knew: Home's next-action card is a
 * deterministic non-LLM rule precisely because Phil could not be trusted with
 * it.
 *
 * This module costs ZERO new database queries. It serializes a rollup that was
 * already computed and already thrown away.
 *
 * BOUNDED BY CONSTRUCTION. Every list is capped and every number is rounded, so
 * a large workspace cannot grow the prompt without bound. Coverage flags are
 * emitted honestly: "no finance data loaded" and "zero dollars" are different
 * claims, and collapsing them is how a grounded answer becomes a wrong one.
 */

import type { CrossPillarRollup } from '../../world-model/domain/crossPillarRollup.ts';
import type { Program } from '../../world-model/domain/program.ts';
import { currentOrgAssertions } from '../../world-model/domain/assertion.ts';
import type { Donation } from '../../world-model/domain/donation.ts';
import type { FinancialTransaction } from '../../world-model/domain/financialTransaction.ts';
import type { GrantApplication } from '../../world-model/domain/grantApplication.ts';
import type { WorldModelSnapshot } from '../../world-model/domain/snapshot.ts';
import type { PhilV3Citation } from '../citation.ts';

/** Bounds for this block. The single edit point for its blast radius. */
export const CROSS_PILLAR_CAPS = {
  /** Programs listed with spend against budget. */
  programBurn: 8,
  /** Distinct revenue sources listed. */
  revenueSources: 6,
  /** Distinct grant statuses listed. */
  grantStatuses: 8,
  /** Defensive ceiling on the whole block. */
  blockMax: 2400,
} as const;

/** Whole dollars with thousands separators. Never a fabricated precision. */
function usd(value: number): string {
  const n = Number.isFinite(value) ? value : 0;
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

/** Program id -> display name, for turning a bare id into something citable. */
function nameIndex(programs: readonly Program[]): Map<string, string> {
  const index = new Map<string, string>();
  for (const program of programs) {
    const id = String(program.id ?? '').trim();
    if (id.length > 0) index.set(id, String(program.name ?? '').trim());
  }
  return index;
}

/**
 * Serialize the already-computed cross-pillar rollup into prompt lines.
 *
 * Returns an empty array when there is nothing honest to say, so the caller can
 * append unconditionally without emitting a header over no content.
 */
export function serializeCrossPillar(
  rollup: CrossPillarRollup | null | undefined,
  programs: readonly Program[],
): string[] {
  if (!rollup) return [];

  const lines: string[] = [];
  const names = nameIndex(programs);

  // ── Revenue ──────────────────────────────────────────────────────────────
  if (rollup.hasFinancialData) {
    const sources = Object.entries(rollup.revenueBySource)
      .filter(([, amount]) => Number.isFinite(amount) && amount > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, CROSS_PILLAR_CAPS.revenueSources);
    const breakdown =
      sources.length > 0
        ? ` By source: ${sources.map(([source, amount]) => `${source} ${usd(amount)}`).join(', ')}.`
        : '';
    lines.push(`Recorded revenue in the loaded window: ${usd(rollup.totalRevenue)}.${breakdown}`);
  } else {
    // Distinguishing these two is the whole point of the coverage flags. An
    // org with no connector is not an org that raised nothing.
    lines.push(
      'No financial transactions are loaded, so revenue and spend are UNKNOWN rather than zero. ' +
        'Say so plainly instead of reporting $0.',
    );
  }

  // ── Grants by status ─────────────────────────────────────────────────────
  const statuses = Object.entries(rollup.grantsByStatus)
    .filter(([, count]) => Number.isFinite(count) && count > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, CROSS_PILLAR_CAPS.grantStatuses);
  if (statuses.length > 0) {
    lines.push(
      `Grant applications by status: ${statuses.map(([status, count]) => `${status} ${count}`).join(', ')}.`,
    );
  }

  // ── Per-program spend against budget ─────────────────────────────────────
  const burn = rollup.programBurn.slice(0, CROSS_PILLAR_CAPS.programBurn);
  if (burn.length > 0) {
    lines.push('Per program (spend against budget; cite a program as [program:<id>]):');
    for (const row of burn) {
      const id = String(row.programId ?? '').trim();
      const name = names.get(id) || 'Unnamed program';
      const budget =
        typeof row.budget === 'number' && Number.isFinite(row.budget)
          ? `budget ${usd(row.budget)}`
          : 'budget not set';
      const remaining =
        typeof row.remaining === 'number' && Number.isFinite(row.remaining)
          ? `, remaining ${usd(row.remaining)}`
          : '';
      lines.push(`- ${name} (id: ${id}) — spend ${usd(row.spend)}, ${budget}${remaining}`);
    }
    if (rollup.programBurn.length > burn.length) {
      lines.push(
        `- ...and ${rollup.programBurn.length - burn.length} more program(s) not shown. ` +
          'Call list_active_programs for the rest.',
      );
    }
  }

  if (rollup.uncategorizedBurn > 0) {
    lines.push(
      `Expenses matching no program: ${usd(rollup.uncategorizedBurn)}. ` +
        'Attribute these before quoting a per-program cost as complete.',
    );
  }

  if (!rollup.hasBudgetData && burn.length > 0) {
    lines.push(
      'No program budgets are recorded, so "remaining" is unknown for every program above.',
    );
  }

  if (lines.length === 0) return [];

  const header =
    'Cross-pillar rollup (derived from rows already loaded this turn; ' +
    'call a list tool if you need fresher or wider data):';
  const block = [header, ...lines];

  // Defensive ceiling. Drop whole lines rather than cutting one mid-number,
  // because a truncated dollar figure reads as a real one.
  let total = block.join('\n').length;
  while (total > CROSS_PILLAR_CAPS.blockMax && block.length > 2) {
    block.pop();
    total = block.join('\n').length;
  }
  if (block.length > 1 && total > CROSS_PILLAR_CAPS.blockMax) return [];
  return block;
}

export interface PerceiveFund {
  id: string;
  name: string;
  type: string;
  balance: number;
  status: string;
  programId?: string | null;
  netAssetClass?: string | null;
  restrictionType?: string | null;
}

export interface GrantApplicationDetails {
  title?: string | null;
  funderName?: string | null;
  amountRequested?: number | null;
  amountAwarded?: number | null;
  deadline?: string | null;
  reportingDueDate?: string | null;
  decisionDate?: string | null;
  reminderDate?: string | null;
}

export type HydratedGrantApplication = GrantApplication & GrantApplicationDetails;

export interface StageBaselineInput {
  snapshot: Pick<
    WorldModelSnapshot,
    'loaded' | 'assertions' | 'donations' | 'financialTransactions'
  > & { grantApplications: ReadonlyArray<HydratedGrantApplication> };
  funds?: ReadonlyArray<PerceiveFund>;
}

export interface StageContextSourceEntry {
  snippet: string;
  citation: PhilV3Citation;
}

export interface StageContextPack {
  lines: string[];
  sources: StageContextSourceEntry[];
}

export const STAGE_CONTEXT_CAPS = {
  assertions: 20,
  grantApplications: 10,
  donations: 8,
  transactions: 8,
  funds: 8,
  snippetMax: 240,
} as const;

const CLOSED_GRANT_STATUSES = new Set(['declined', 'withdrawn', 'rejected', 'closed', 'archived']);
const CITATION_ID_FIELDS: Readonly<Record<string, string>> = {
  assertion: 'assertionId',
  grant_application: 'applicationId',
  donation: 'donationId',
  transaction: 'transactionId',
  financial: 'transactionId',
  fund: 'fundId',
  grant: 'grantId',
  nonprofit: 'nonprofitId',
};

const strField = (row: Record<string, unknown>, key: string): string =>
  typeof row[key] === 'string' ? (row[key] as string).trim() : '';

const numField = (row: Record<string, unknown>, key: string): number | null => {
  const v = row[key];
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
};

const joinNonEmpty = (parts: Array<string | null | undefined>, sep = ', '): string =>
  parts
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim())
    .join(sep);

/** Map a `nonprofit_grant_applications` row + joined opportunity into `HydratedGrantApplication`. */
export function mapPerceivedGrantApplication(
  row: Record<string, unknown>,
  nonprofitId: string,
): HydratedGrantApplication {
  const createdAt = strField(row, 'created_at');
  const rawOpp = Array.isArray(row.grant_opportunity)
    ? row.grant_opportunity[0]
    : row.grant_opportunity;
  const opp = rawOpp && typeof rawOpp === 'object' ? (rawOpp as Record<string, unknown>) : null;
  return {
    id: strField(row, 'id'),
    createdAt,
    updatedAt: strField(row, 'updated_at') || createdAt,
    nonprofitId,
    grantOpportunityId: strField(row, 'grant_opportunity_id'),
    workspaceGrantId: null,
    programId: strField(row, 'program_id') || null,
    status: strField(row, 'status') || 'draft',
    questionAnswers: [],
    documentChecklist: [],
    submittedAt: strField(row, 'submitted_date') || null,
    notes: null,
    title: opp ? strField(opp, 'title') || null : null,
    funderName: opp ? strField(opp, 'funder_name') || null : null,
    amountRequested: numField(row, 'amount_requested'),
    amountAwarded: numField(row, 'amount_awarded'),
    deadline: opp ? strField(opp, 'deadline') || null : null,
    decisionDate: strField(row, 'decision_date') || null,
    reminderDate: strField(row, 'reminder_date') || null,
  };
}

/** Map a non-PII `donations` row into the world-model `Donation`. */
export function mapPerceivedDonation(row: Record<string, unknown>, nonprofitId: string): Donation {
  const createdAt = strField(row, 'created_at');
  return {
    id: strField(row, 'id'),
    createdAt,
    updatedAt: createdAt,
    nonprofitId,
    programId: strField(row, 'program_id') || null,
    campaignId: strField(row, 'campaign_id') || null,
    donorName: null,
    donorId: null,
    amount: numField(row, 'amount') ?? 0,
    currency: strField(row, 'currency') || 'USD',
    status: strField(row, 'status') || 'unknown',
    type: row.is_recurring === true ? 'recurring' : 'one_time',
    receivedAt: strField(row, 'received_date') || createdAt || null,
    isRestricted: strField(row, 'fund_id').length > 0,
    restrictionNote: null,
  };
}

/** Map a `nonprofit_funds` row into a compact fund summary. */
export function mapPerceivedFund(row: Record<string, unknown>): PerceiveFund {
  return {
    id: strField(row, 'id'),
    name: strField(row, 'name') || 'Fund',
    type: strField(row, 'type') || 'unrestricted',
    balance: numField(row, 'balance') ?? 0,
    status: strField(row, 'status') || 'active',
    programId: strField(row, 'program_id') || null,
    netAssetClass: strField(row, 'net_asset_class') || null,
    restrictionType: strField(row, 'restriction_type') || null,
  };
}

const clipInline = (text: string, max = STAGE_CONTEXT_CAPS.snippetMax): string => {
  const norm = text.replace(/\s+/g, ' ').trim();
  return norm.length <= max ? norm : `${norm.slice(0, max - 3)}...`;
};

const isoDate = (v: string | null | undefined): string =>
  typeof v === 'string' ? (v.trim().length >= 10 ? v.trim().slice(0, 10) : v.trim()) : '';

const formatMoney = (n: number): string =>
  !Number.isFinite(n)
    ? '0'
    : Math.abs(n % 1) < 0.005
      ? Math.round(n).toLocaleString('en-US')
      : n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

interface StageEntry {
  id: string;
  detail: string;
  citation?: PhilV3Citation;
}

const byDateDesc = <T>(rows: ReadonlyArray<T>, pick: (r: T) => string | null | undefined): T[] =>
  [...rows].sort((a, b) => (pick(b) || '').localeCompare(pick(a) || ''));

function grantDetail(ga: HydratedGrantApplication): string {
  const t = ga.title?.trim() ?? '';
  const f = ga.funderName?.trim() ?? '';
  const fallback = ga.grantOpportunityId
    ? `Opportunity ${ga.grantOpportunityId}`
    : `Application ${ga.id}`;
  const label = t && f ? `${t} (${f})` : t || f || fallback;
  const deadline = isoDate(ga.deadline);
  const reporting = isoDate(ga.reportingDueDate);
  const reminder = !deadline && !reporting ? isoDate(ga.reminderDate) : '';
  const amt = (n: number | null | undefined, v: string): string | null =>
    typeof n === 'number' && Number.isFinite(n) ? `${v} $${formatMoney(n)}` : null;
  const parts = joinNonEmpty(
    [
      `status: ${ga.status || 'unknown'}`,
      amt(ga.amountAwarded, 'awarded'),
      amt(ga.amountRequested, 'requested'),
      deadline ? `deadline ${deadline}` : null,
      reporting ? `reporting due ${reporting}` : null,
      reminder ? `reminder ${reminder}` : null,
      isoDate(ga.submittedAt) ? `submitted ${isoDate(ga.submittedAt)}` : null,
    ],
    ' | ',
  );
  return clipInline(`${label} | ${parts}`);
}

const donationEntry = (d: Donation): StageEntry => {
  const meta = joinNonEmpty([
    d.status,
    d.type === 'recurring' ? 'recurring' : null,
    d.campaignId ? `campaign ${d.campaignId}` : null,
  ]);
  const dt = isoDate(d.receivedAt || d.createdAt) || 'date unknown';
  const cur = (d.currency || 'USD').trim().toUpperCase();
  return {
    id: d.id,
    detail: clipInline(`Gift $${formatMoney(d.amount)} ${cur} on ${dt} (${meta || 'recorded'})`),
    citation: { kind: 'donation', donationId: d.id },
  };
};

const txEntry = (tx: FinancialTransaction): StageEntry => {
  const tags = joinNonEmpty([tx.category, tx.fundType, tx.status]);
  const dt = isoDate(tx.transactionDate || tx.createdAt) || 'date unknown';
  return {
    id: tx.id,
    detail: clipInline(
      `${dt} | ${tx.transactionType} $${formatMoney(Math.abs(tx.amount))}${tags ? ` (${tags})` : ''}`,
    ),
    citation: { kind: 'transaction', transactionId: tx.id },
  };
};

const fundEntry = (f: PerceiveFund): StageEntry => {
  const meta = joinNonEmpty([f.type, f.restrictionType, f.netAssetClass, f.status]);
  return {
    id: f.id,
    detail: clipInline(`${f.name} (${meta || 'fund'}), balance $${formatMoney(f.balance)}`),
    citation: { kind: 'fund', fundId: f.id },
  };
};

/** Map a JSON-declared stage citation object to its canonical marker key, or null. */
export function declaredStageCitationKey(obj: Record<string, unknown>): string | null {
  const kind = typeof obj.kind === 'string' ? obj.kind : '';
  const field = CITATION_ID_FIELDS[kind];
  const id = field ? obj[field] : undefined;
  return typeof id === 'string' && id.length > 0 ? `${kind}:${id}` : null;
}

/** Build bounded inline-citable lines and backing sources for stage context. */
export function buildStageContextPack(input: StageBaselineInput): StageContextPack {
  const lines: string[] = [];
  const sources: StageContextSourceEntry[] = [];
  const emit = (header: string, kind: string, entries: ReadonlyArray<StageEntry>): void => {
    if (entries.length === 0) return;
    lines.push(header);
    for (const e of entries) {
      lines.push(`  - ${e.detail} [${kind}:${e.id}]`);
      if (e.citation) sources.push({ snippet: e.detail, citation: e.citation });
    }
  };

  const { snapshot } = input;
  const assertions = currentOrgAssertions(snapshot.assertions ?? [])
    .filter((a) => a.content.trim() && a.id.trim())
    .slice(0, STAGE_CONTEXT_CAPS.assertions)
    .map((a): StageEntry => ({
      id: a.id,
      detail: a.content.trim(),
      ...(a.licensesOrgClaim ? { citation: { kind: 'assertion', assertionId: a.id } } : {}),
    }));
  emit('Current assertions (cite inline as [assertion:<id>]):', 'assertion', assertions);

  const openApps = (snapshot.grantApplications ?? [])
    .filter(
      (ga) => ga.id.trim() && !CLOSED_GRANT_STATUSES.has((ga.status || '').trim().toLowerCase()),
    )
    .slice(0, STAGE_CONTEXT_CAPS.grantApplications)
    .map((ga): StageEntry => ({
      id: ga.id,
      detail: grantDetail(ga),
      citation: { kind: 'grant_application', applicationId: ga.id },
    }));
  emit(
    `Grant applications (${openApps.length} open or awarded; cite inline as [grant_application:<id>]):`,
    'grant_application',
    openApps,
  );

  const validDonations = (snapshot.donations ?? []).filter((d) => d.id.trim());
  if (validDonations.length === 0) {
    if (snapshot.loaded.has('donations'))
      lines.push('Recent donations (loaded, zero donor PII): 0 gifts on file.');
  } else {
    const sorted = byDateDesc(validDonations, (d) => d.receivedAt || d.createdAt);
    const total = sorted.reduce((s, d) => s + (Number.isFinite(d.amount) ? d.amount : 0), 0);
    emit(
      `Recent donations (${sorted.length} loaded, $${formatMoney(total)} total, zero donor PII; cite inline as [donation:<id>]):`,
      'donation',
      sorted.slice(0, STAGE_CONTEXT_CAPS.donations).map(donationEntry),
    );
  }

  if (snapshot.loaded.has('financial_transactions')) {
    const txs = byDateDesc(
      (snapshot.financialTransactions ?? []).filter((tx) => tx.id.trim()),
      (tx) => tx.transactionDate || tx.createdAt,
    );
    emit(
      `Recent financial transactions (${txs.length} loaded; cite inline as [transaction:<id>]):`,
      'transaction',
      txs.slice(0, STAGE_CONTEXT_CAPS.transactions).map(txEntry),
    );
    const funds = (input.funds ?? [])
      .filter((f) => f.id.trim() && f.status !== 'archived' && f.status !== 'closed')
      .slice(0, STAGE_CONTEXT_CAPS.funds);
    emit(
      `Funds on file (${funds.length} loaded; cite inline as [fund:<id>]):`,
      'fund',
      funds.map(fundEntry),
    );
  }

  return { lines, sources };
}
