import type { SavedReportRevision } from '@features/artifacts';
import { loadReportRequests } from '@features/funder-report';
import { letterheadFrom } from '@lib/export/reportStandards';
import type { BoardPackDonation, BoardPackTxn } from '../../../utils/boardMoneyPackModel';
import { captureBrandForReport, personLine } from '../reportBrand';
import { buildBoardPackageSnapshot } from './buildBoardPackageSnapshot';
import type { ReportingMonth } from './period';

/**
 * Prepare and save version 1 of a board package. Loaded on the click that
 * needs it, so the report contract, the brand capture and the validator stay
 * out of the finance bundle until a person asks for a package.
 *
 * The letterhead comes from Settings > Report standards through the same
 * `letterheadFrom` every exporter reads: the preparer and reviewer named
 * there fill the approval block, and the organization's accent and logo
 * become the document's brand.
 */
export interface PrepareBoardPackageInput {
  nonprofit: Record<string, unknown>;
  actorId: string;
  month: ReportingMonth;
  transactions: readonly BoardPackTxn[];
  donations: readonly BoardPackDonation[];
  cash: {
    balance: number | null;
    asOf: string | null;
    currency: string | null;
    source?: 'accounts' | 'fund_register';
  };
}

export interface PreparedBoardPackage {
  saved: SavedReportRevision;
  issues: string[];
}

export async function prepareBoardPackage(
  input: PrepareBoardPackageInput,
): Promise<PreparedBoardPackage> {
  const nonprofitId = typeof input.nonprofit.id === 'string' ? input.nonprofit.id : '';
  if (!nonprofitId) throw new Error('Choose an organization before preparing a board package.');
  const letterhead = letterheadFrom(input.nonprofit);
  const { brand, issues } = await captureBrandForReport(input.nonprofit, letterhead);
  const artifactId = crypto.randomUUID();
  const { standards } = letterhead;
  const built = buildBoardPackageSnapshot({
    artifactId,
    transactions: input.transactions,
    donations: input.donations,
    brand,
    setup: {
      nonprofitId,
      organizationName: letterhead.displayName,
      actorId: input.actorId,
      month: input.month,
      recipient: 'Board of Directors',
      preparer: personLine(standards.preparer),
      reviewer: personLine(standards.reviewer),
      confirmedAt: new Date().toISOString(),
      currency: (input.cash.currency || 'USD').toUpperCase(),
      cashOnHand:
        input.cash.balance !== null && Number.isFinite(input.cash.balance)
          ? input.cash.balance
          : null,
      cashAsOf: input.cash.asOf,
      cashSource: input.cash.source ?? 'accounts',
    },
  });
  if (!built.doc) throw new Error(built.issues.join(' '));
  const { makeCreateRequest, saveReport } = await loadReportRequests();
  const saved = await saveReport(makeCreateRequest(built.doc, crypto.randomUUID()));
  return { saved, issues: [...new Set([...issues, ...built.issues])] };
}
