import { financialsApi, programsApi } from '@api';
import type { SavedReportRevision } from '@features/artifacts';
import { loadReportRequests } from '@features/funder-report';
import { letterheadFrom } from '@lib/export/reportStandards';
import { captureBrandForReport, personLine } from '../reportBrand';
import { buildRestrictedFundsSnapshot } from './buildRestrictedFundsSnapshot';
import type {
  DonationLike,
  FundRecord,
  InflowLike,
  ReleaseRecord,
  RollforwardPeriod,
} from './restrictedFundsModel';

/**
 * Prepare and save version 1 of a restricted funds rollforward. Loaded on the
 * click that needs it, so the register and release reads, the report contract
 * and the brand capture stay out of the finance bundle until a person asks.
 * Transactions and gifts come from the tab; the Funds register, the recorded
 * releases and the program names are read here. A failed read is an error.
 */
export interface PrepareRestrictedFundsInput {
  nonprofit: Record<string, unknown>;
  actorId: string;
  period: RollforwardPeriod;
  transactions: readonly InflowLike[];
  donations: readonly DonationLike[];
  currency: string | null;
}

export interface PreparedRestrictedFunds {
  saved: SavedReportRevision;
  issues: string[];
}

const toNumber = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};
const text = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);

export async function readFundsAndReleases(nonprofitId: string): Promise<{
  funds: FundRecord[];
  releases: ReleaseRecord[];
  programNames: Record<string, string>;
}> {
  const [fundsRes, releasesRes, programsRes] = await Promise.all([
    financialsApi.listFunds(nonprofitId),
    financialsApi.listNetAssetReleases(nonprofitId),
    programsApi.list(nonprofitId),
  ]);
  if (fundsRes.error || releasesRes.error || programsRes.error)
    throw new Error('The Funds register could not be read. Reload and try again.');
  const funds = ((fundsRes.data ?? []) as Array<Record<string, unknown>>).map(
    (row): FundRecord => ({
      id: String(row.id ?? ''),
      name: String(row.name ?? 'Fund'),
      restrictionType: text(row.restriction_type) ?? text(row.type),
      netAssetClass: text(row.net_asset_class),
      programId: text(row.program_id),
      purpose: text(row.designation_label) ?? text(row.description),
      expiresAt: text(row.expires_at),
      balance: toNumber(row.balance),
      status: String(row.status ?? 'active'),
    }),
  );
  const releases = ((releasesRes.data ?? []) as Array<Record<string, unknown>>).map(
    (row): ReleaseRecord => ({
      id: String(row.id ?? ''),
      fundId: text(row.fund_id),
      amount: toNumber(row.amount),
      releasedOn: String(row.released_on ?? ''),
      satisfiedBy: String(row.satisfied_by ?? ''),
      note: text(row.note),
    }),
  );
  const envelope = (programsRes.data ?? {}) as { programs?: unknown } | unknown[];
  const list = Array.isArray(envelope)
    ? envelope
    : Array.isArray((envelope as { programs?: unknown }).programs)
      ? ((envelope as { programs: unknown[] }).programs as unknown[])
      : [];
  const programNames: Record<string, string> = {};
  for (const p of list as Array<Record<string, unknown>>)
    if (p.id) programNames[String(p.id)] = String(p.name ?? p.program_name ?? '').trim();
  return { funds, releases, programNames };
}

export async function prepareRestrictedFunds(
  input: PrepareRestrictedFundsInput,
): Promise<PreparedRestrictedFunds> {
  const nonprofitId = typeof input.nonprofit.id === 'string' ? input.nonprofit.id : '';
  if (!nonprofitId) throw new Error('Choose an organization before preparing a funds report.');
  const { funds, releases, programNames } = await readFundsAndReleases(nonprofitId);
  const letterhead = letterheadFrom(input.nonprofit);
  const { brand, issues } = await captureBrandForReport(input.nonprofit, letterhead);
  const artifactId = crypto.randomUUID();
  const { standards } = letterhead;
  const built = buildRestrictedFundsSnapshot({
    artifactId,
    transactions: input.transactions,
    donations: input.donations,
    funds,
    releases,
    programNames,
    brand,
    setup: {
      nonprofitId,
      organizationName: letterhead.displayName,
      actorId: input.actorId,
      period: input.period,
      recipient: 'Board of Directors',
      preparer: personLine(standards.preparer),
      reviewer: personLine(standards.reviewer),
      confirmedAt: new Date().toISOString(),
      currency: (input.currency || 'USD').toUpperCase(),
    },
  });
  if (!built.doc) throw new Error(built.issues.join(' '));
  const { makeCreateRequest, saveReport } = await loadReportRequests();
  const saved = await saveReport(makeCreateRequest(built.doc, crypto.randomUUID()));
  return { saved, issues: [...new Set([...issues, ...built.issues])] };
}
