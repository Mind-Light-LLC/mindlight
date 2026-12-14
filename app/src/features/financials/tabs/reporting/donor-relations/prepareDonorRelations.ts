import type { SavedReportRevision } from '@features/artifacts';
import { loadReportRequests } from '@features/funder-report';
import { letterheadFrom } from '@lib/export/reportStandards';
import { captureBrandForReport, personLine } from '../reportBrand';
import { buildDonorRelationsSnapshot } from './buildDonorRelationsSnapshot';
import type { DonorGiftLike } from './donorRelationsModel';

/**
 * Prepare and save version 1 of a donor relations report. Loaded on the
 * click that needs it, so the report contract and the brand capture stay
 * out of the finance bundle until a person asks. The gifts come from the
 * tab; nothing else is read.
 */
export interface PrepareDonorRelationsInput {
  nonprofit: Record<string, unknown>;
  actorId: string;
  year: number;
  donations: readonly DonorGiftLike[];
  currency: string | null;
}

export interface PreparedDonorRelations {
  saved: SavedReportRevision;
  issues: string[];
}

export async function prepareDonorRelations(
  input: PrepareDonorRelationsInput,
): Promise<PreparedDonorRelations> {
  const nonprofitId = typeof input.nonprofit.id === 'string' ? input.nonprofit.id : '';
  if (!nonprofitId) throw new Error('Choose an organization before preparing a donor report.');
  const letterhead = letterheadFrom(input.nonprofit);
  const { brand, issues } = await captureBrandForReport(input.nonprofit, letterhead);
  const artifactId = crypto.randomUUID();
  const { standards } = letterhead;
  const built = buildDonorRelationsSnapshot({
    artifactId,
    donations: input.donations,
    brand,
    setup: {
      nonprofitId,
      organizationName: letterhead.displayName,
      actorId: input.actorId,
      year: input.year,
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
