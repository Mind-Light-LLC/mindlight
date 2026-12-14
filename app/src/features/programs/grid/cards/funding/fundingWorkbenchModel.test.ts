import { afterEach, describe, expect, it, vi } from 'vitest';
import { programsPageFixture } from '../../data/programsPageFixture';

const portal = vi.hoisted(() => ({ open: vi.fn() }));
vi.mock('@features/phil', () => ({
  openSidePortal: (...args: unknown[]) => portal.open(...args),
}));

import {
  buildPortfolioMatrixEntries,
  computeUncoveredGap,
  launchFunderProgressDraft,
  streamFundingRenewalCase,
  streamPortfolioExecutiveReview,
} from './fundingWorkbenchModel';

afterEach(() => vi.clearAllMocks());

describe('fundingWorkbenchModel', () => {
  it('computes uncovered budget gaps, builds matrix entries, and opens grounded Side Portal drafts', () => {
    expect(computeUncoveredGap(85000, 40000, 18000)).toBe(27000);
    expect(computeUncoveredGap(null, 10000, 0)).toBeNull();

    const data = programsPageFixture({
      activeEnrollment: { total: 50, byProgram: { 'prog-pantry': 50 } },
    });
    const entries = buildPortfolioMatrixEntries(data);
    expect(entries[0].costPerParticipantUsd).toBe(1700);

    streamFundingRenewalCase(data.programs[0], data, undefined, undefined);
    streamPortfolioExecutiveReview(data, entries);
    launchFunderProgressDraft(
      data,
      { id: 'a1', title: 'CalFood', funder: 'CDSS', awardedAmount: 50000 },
      data.programs[0],
      [],
    );
    expect(portal.open).toHaveBeenCalledTimes(3);
  });
});
