import { describe, expect, it } from 'vitest';
import {
  computeAssuranceTierShares,
  computeEmergencyExceptions,
  computeExpiringProofs,
  computeVerificationQueueSummary,
  computeWalletPassCounts,
  type DocumentRequest,
  type EligibilityPass,
  type EligibilityReceipt,
  type ProgramIncomeLimit,
  type VerificationOverview,
} from '@api/domains/eligibilityVerification';
import type { Household, ResidentConsent } from '@api/domains/cases';
import {
  ASSURANCE_TIERS_MAX_ROWS,
  EMERGENCY_EXCEPTIONS_MAX_ROWS,
  PROGRAM_RULE_PACKS_MAX_ROWS,
  QUEUE_MAX_ROWS,
  SOURCES_MAX_ROWS,
  WHAT_WE_KEEP_LISTS,
  buildAssuranceTierRows,
  buildEmergencyExceptionRows,
  buildProgramRulePackRows,
  buildSourceConnectorRows,
  buildVerificationQueueRows,
  filterConfidentialOverview,
  formatIncomeBandSummary,
  sanitizeVerificationText,
  sha256HexDigest,
} from './eligibilityGridModel';

const NOW = new Date('2026-11-20T12:00:00Z');

function makeReceipt(overrides: Partial<EligibilityReceipt> = {}): EligibilityReceipt {
  return {
    id: 'rec-1',
    nonprofitId: 'np-1',
    householdId: 'hh-1',
    householdName: 'Rivera Household',
    householdRestricted: false,
    applicantPersonId: 'person-1',
    enrollmentId: null,
    programId: 'prog-1',
    programName: 'Rental Assistance',
    consentId: 'con-1',
    incomeBand: '<=50% AMI',
    incomeBasis: 'ami',
    incomePercent: 42,
    householdSize: 3,
    assuranceTier: 1,
    source: 'bank',
    receiptHash: 'a'.repeat(64),
    status: 'pending',
    approvedBy: null,
    approvedAt: null,
    expiresAt: '2027-02-20T12:00:00Z',
    revokedAt: null,
    decisionReason: null,
    createdBy: 'staff-1',
    createdAt: '2026-11-20T08:00:00Z',
    updatedAt: '2026-11-20T08:00:00Z',
    ...overrides,
  };
}

function makeHousehold(overrides: Partial<Household> = {}): Household {
  return {
    id: 'hh-1',
    nonprofitId: 'np-1',
    displayName: 'Rivera Household',
    headPersonId: 'person-1',
    declaredSize: 3,
    city: 'Oakland',
    state: 'CA',
    postalCode: '94612',
    restricted: false,
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
    ...overrides,
  };
}

function makeOverview(parts: Partial<VerificationOverview> = {}): VerificationOverview {
  const receipts = parts.receipts ?? [makeReceipt()];
  const passes: EligibilityPass[] = parts.passes ?? [];
  const consents: ResidentConsent[] = parts.consents ?? [];
  const incomeLimits: ProgramIncomeLimit[] = parts.incomeLimits ?? [];
  const documentRequests: DocumentRequest[] = parts.documentRequests ?? [];
  const households = parts.households ?? [makeHousehold()];
  return {
    receipts,
    passes,
    consents,
    incomeLimits,
    documentRequests,
    households,
    queue: computeVerificationQueueSummary(receipts, documentRequests, NOW),
    assuranceTiers: computeAssuranceTierShares(receipts, NOW),
    expiringProofs: computeExpiringProofs(receipts, documentRequests, NOW),
    emergencyExceptions: computeEmergencyExceptions(receipts, households, NOW),
    walletPasses: computeWalletPassCounts(passes, households, consents, NOW),
  };
}

describe('eligibilityGridModel', () => {
  it('strips dollar income, account numbers, logins, statements, transactions, and employers', () => {
    const dirty =
      '$48,250 salary from employer Acme login password statement transaction account 99887766 <=50% AMI';
    const clean = sanitizeVerificationText(dirty, 'Band');
    expect(clean).toBe('from Acme <=50% AMI');
    expect(clean).not.toMatch(/\$|48,250|99887766|login|statement|transaction|employer|salary/i);

    const bandSummary = formatIncomeBandSummary({
      incomeBand: '$32,000 <=30% AMI',
      incomeBasis: 'ami',
      incomePercent: 28,
      householdSize: 4,
    });
    expect(bandSummary).toBe('28% AMI (<=30% AMI) · HH 4');
    expect(bandSummary).not.toContain('$');
  });

  it('hides confidential households from non-assigned staff and never counts Wallet passes for them', () => {
    const confidentialHh = makeHousehold({
      id: 'hh-dv',
      displayName: 'Confidential Safe House',
      restricted: true,
    });
    const openHh = makeHousehold({ id: 'hh-open', displayName: 'Chen Household' });
    const receipts = [
      makeReceipt({ id: 'r-open', householdId: 'hh-open', householdName: 'Chen Household' }),
      makeReceipt({
        id: 'r-dv',
        householdId: 'hh-dv',
        householdName: 'Confidential Safe House',
        householdRestricted: true,
      }),
    ];
    const passes: EligibilityPass[] = [
      {
        id: 'p-dv',
        nonprofitId: 'np-1',
        householdId: 'hh-dv',
        householdName: 'Confidential Safe House',
        householdRestricted: true,
        receiptId: 'r-dv',
        serial: 'ser-dv',
        platform: 'apple',
        status: 'issued',
        goodThrough: '2027-03-01',
        issuedBy: 'staff-2',
        issuedAt: '2026-11-10T00:00:00Z',
        revokedAt: null,
        revocationReason: null,
        createdAt: '2026-11-10T00:00:00Z',
        updatedAt: '2026-11-10T00:00:00Z',
      },
    ];
    const overview = makeOverview({ households: [openHh, confidentialHh], receipts, passes });

    const nonAssigned = filterConfidentialOverview(overview, [], NOW);
    expect(nonAssigned.households.map((h) => h.id)).toEqual(['hh-open']);
    expect(nonAssigned.receipts.map((r) => r.id)).toEqual(['r-open']);
    expect(nonAssigned.queue.readyToApproveCount).toBe(1);
    expect(nonAssigned.walletPasses.totalActive).toBe(0);

    const assigned = filterConfidentialOverview(overview, ['hh-dv'], NOW);
    expect(assigned.households.map((h) => h.id)).toEqual(['hh-open', 'hh-dv']);
    expect(assigned.receipts).toHaveLength(2);
    expect(assigned.walletPasses.totalActive).toBe(0);
    expect(assigned.passes).toHaveLength(0);
  });

  it('enforces strict row caps across queue (4), tiers (3), rule packs (4), exceptions (3), and sources (3)', () => {
    const receipts = Array.from({ length: 6 }, (_, idx) =>
      makeReceipt({
        id: `rec-${idx}`,
        householdId: `hh-${idx}`,
        householdName: `Household ${idx}`,
        source: 'self_attestation',
        assuranceTier: 3,
      }),
    );
    const limits: ProgramIncomeLimit[] = Array.from({ length: 6 }, (_, idx) => ({
      id: `lim-${idx}`,
      nonprofitId: 'np-1',
      programId: `prog-${idx}`,
      programName: `Program ${idx}`,
      incomeBasis: 'ami',
      maxPercent: 50,
      householdSize: null,
      areaLabel: null,
      proofValidDays: 90,
      sourceLabel: null,
      effectiveFrom: '2026-01-01',
      effectiveTo: null,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    }));
    const overview = makeOverview({ receipts, incomeLimits: limits });

    const queue = buildVerificationQueueRows(overview);
    expect(queue.rows).toHaveLength(QUEUE_MAX_ROWS);
    expect(queue.extraCount).toBe(2);

    expect(buildAssuranceTierRows(overview.assuranceTiers)).toHaveLength(ASSURANCE_TIERS_MAX_ROWS);

    const rules = buildProgramRulePackRows(limits);
    expect(rules.rows).toHaveLength(PROGRAM_RULE_PACKS_MAX_ROWS);
    expect(rules.extraCount).toBe(2);

    const exceptions = buildEmergencyExceptionRows(overview.emergencyExceptions);
    expect(exceptions.rows).toHaveLength(EMERGENCY_EXCEPTIONS_MAX_ROWS);
    expect(exceptions.extraCount).toBe(3);

    const sources = buildSourceConnectorRows([
      { id: 'bank_and_payroll', status: 'connected' },
      { id: 'irs_transcript_8821', status: 'connected' },
      { id: 'utility_account', status: 'connected' },
    ]);
    expect(sources).toHaveLength(SOURCES_MAX_ROWS);
    expect(sources).toEqual([
      ['Bank and payroll deposits', 'Connected'],
      ['IRS transcript with Form 8821 consent', 'Not connected'],
      ['Utility account', 'Not connected'],
    ]);
    expect(WHAT_WE_KEEP_LISTS.neverKept).toContain('bank login or account numbers');
  });

  it('produces a 64-character lowercase SHA-256 hex digest', async () => {
    const digest = await sha256HexDigest('sample-verification-link-token');
    expect(digest).toMatch(/^[0-9a-f]{64}$/);
  });
});
