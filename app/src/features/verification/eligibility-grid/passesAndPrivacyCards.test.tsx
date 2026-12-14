import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CardFace, cardSize, type CardSlot } from '@features/widgets';
import {
  computeAssuranceTierShares,
  computeEmergencyExceptions,
  computeExpiringProofs,
  computeVerificationQueueSummary,
  computeWalletPassCounts,
  type EligibilityPass,
  type EligibilityReceipt,
  type VerificationOverview,
} from '@api/domains/eligibilityVerification';
import { EligibilityGridProvider } from './eligibilityGridContext';
import {
  ELIGIBILITY_PASSES_CARD,
  EMERGENCY_EXCEPTIONS_CARD,
  EXPIRING_PROOFS_CARD,
  SOURCES_CARD,
  WHAT_WE_KEEP_CARD,
} from './passesAndPrivacyCards';

const NOW = new Date();
const IN_SEVEN_DAYS = new Date(NOW.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
const IN_SIXTY_DAYS = new Date(NOW.getTime() + 60 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
const TWO_DAYS_AGO = new Date(NOW.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString();

function makeSlot(
  card: CardSlot['card'],
  sizeClass: CardSlot['sizeClass'] = 'wide',
  overrides: Partial<CardSlot> = {},
): CardSlot {
  const size =
    sizeClass === '1x1'
      ? cardSize(1, 1)
      : sizeClass === 'large'
        ? cardSize(2, 2)
        : (overrides.size ?? cardSize(2, 1));
  return {
    card,
    visibility: 'full',
    savedSize: size,
    size,
    sizeClass,
    lifted: false,
    controls: {
      arranging: false,
      busy: null,
      handle: null,
      onNextSize: null,
      onCornerDown: null,
    },
    ...overrides,
  };
}

function buildOverview(): VerificationOverview {
  const receipts: EligibilityReceipt[] = Array.from({ length: 4 }, (_, idx) => ({
    id: `exc-${idx}`,
    nonprofitId: 'np-1',
    householdId: `hh-${idx}`,
    householdName: `Exception Household ${idx + 1}`,
    householdRestricted: false,
    applicantPersonId: `p-${idx}`,
    enrollmentId: null,
    programId: 'prog-1',
    programName: 'Crisis Shelter',
    consentId: null,
    incomeBand: '<=30% AMI',
    incomeBasis: 'ami',
    incomePercent: 25,
    householdSize: 2,
    assuranceTier: 3,
    source: 'self_attestation',
    receiptHash: String(idx + 1).repeat(64),
    status: 'approved',
    approvedBy: idx === 0 ? 'sup-1' : null,
    approvedAt: TWO_DAYS_AGO,
    expiresAt: IN_SEVEN_DAYS,
    revokedAt: null,
    decisionReason: null,
    createdBy: 'staff-1',
    createdAt: TWO_DAYS_AGO,
    updatedAt: TWO_DAYS_AGO,
  }));
  const passes: EligibilityPass[] = [
    {
      id: 'pass-a',
      nonprofitId: 'np-1',
      householdId: 'hh-0',
      householdName: 'Exception Household 1',
      householdRestricted: false,
      receiptId: 'exc-0',
      serial: 'ser-a',
      platform: 'apple',
      status: 'issued',
      goodThrough: IN_SIXTY_DAYS,
      issuedBy: 'staff-1',
      issuedAt: TWO_DAYS_AGO,
      revokedAt: null,
      revocationReason: null,
      createdAt: TWO_DAYS_AGO,
      updatedAt: TWO_DAYS_AGO,
    },
    {
      id: 'pass-g',
      nonprofitId: 'np-1',
      householdId: 'hh-1',
      householdName: 'Exception Household 2',
      householdRestricted: false,
      receiptId: 'exc-1',
      serial: 'ser-g',
      platform: 'google',
      status: 'issued',
      goodThrough: IN_SIXTY_DAYS,
      issuedBy: 'staff-1',
      issuedAt: TWO_DAYS_AGO,
      revokedAt: null,
      revocationReason: null,
      createdAt: TWO_DAYS_AGO,
      updatedAt: TWO_DAYS_AGO,
    },
    {
      id: 'pass-l',
      nonprofitId: 'np-1',
      householdId: 'hh-2',
      householdName: 'Exception Household 3',
      householdRestricted: false,
      receiptId: 'exc-2',
      serial: 'ser-l',
      platform: null,
      status: 'issued',
      goodThrough: IN_SIXTY_DAYS,
      issuedBy: 'staff-1',
      issuedAt: TWO_DAYS_AGO,
      revokedAt: null,
      revocationReason: null,
      createdAt: TWO_DAYS_AGO,
      updatedAt: TWO_DAYS_AGO,
    },
  ];

  return {
    receipts,
    passes,
    consents: [],
    incomeLimits: [],
    documentRequests: [],
    households: [],
    queue: computeVerificationQueueSummary(receipts, [], NOW),
    assuranceTiers: computeAssuranceTierShares(receipts, NOW),
    expiringProofs: computeExpiringProofs(receipts, [], NOW),
    emergencyExceptions: computeEmergencyExceptions(receipts, [], NOW),
    walletPasses: computeWalletPassCounts(passes, [], [], NOW),
  };
}

describe('passesAndPrivacyCards', () => {
  it('renders all 5 migrated stencil cards, strict Not connected sources, and row open targets', () => {
    const openSpy = vi.fn();
    render(
      <EligibilityGridProvider
        nonprofitId="np-1"
        actorUserId="sup-1"
        canAct
        initialOverview={buildOverview()}
        onOpenSendLink={vi.fn()}
        onOpenCard={vi.fn()}
      >
        <CardFace
          module={ELIGIBILITY_PASSES_CARD}
          slot={makeSlot(ELIGIBILITY_PASSES_CARD.card, '1x1')}
          open={openSpy}
        />
        <CardFace
          module={EXPIRING_PROOFS_CARD}
          slot={makeSlot(EXPIRING_PROOFS_CARD.card, '1x1')}
          open={openSpy}
        />
        <CardFace
          module={EMERGENCY_EXCEPTIONS_CARD}
          slot={makeSlot(EMERGENCY_EXCEPTIONS_CARD.card, 'large')}
          open={openSpy}
        />
        <CardFace
          module={SOURCES_CARD}
          slot={makeSlot(SOURCES_CARD.card, 'large')}
          open={openSpy}
        />
        <CardFace
          module={WHAT_WE_KEEP_CARD}
          slot={makeSlot(WHAT_WE_KEEP_CARD.card, 'wide', { size: cardSize(4, 1) })}
          open={openSpy}
        />
      </EligibilityGridProvider>,
    );

    expect(screen.getByText('0 partner reuses this month')).toBeInTheDocument();
    expect(screen.getByText(/Apple Wallet 1, Google Wallet 1, Link 1/)).toBeInTheDocument();
    expect(screen.getByText(/Confidential households never get a Wallet pass/)).toBeInTheDocument();
    expect(screen.getByText('Renewals due')).toBeInTheDocument();
    expect(screen.getByText('0 renewal texts sent, 0 renewed.')).toBeInTheDocument();

    expect(screen.getByText('Exception Household 1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Exception Household 1/i }));
    expect(openSpy).toHaveBeenCalledWith({ item: 'exc-0' });

    const irsRow = screen.getByText('IRS transcript with Form 8821 consent').closest('li');
    const utilRow = screen.getByText('Utility account').closest('li');
    const bankRow = screen.getByText('Bank and payroll deposits').closest('li');
    expect(bankRow).toHaveTextContent('Connected');
    expect(irsRow).toHaveTextContent('Not connected');
    expect(utilRow).toHaveTextContent('Not connected');

    fireEvent.click(screen.getByRole('button', { name: /Utility account/i }));
    expect(openSpy).toHaveBeenCalledWith({ item: 'utility_account' });

    expect(
      screen.getByText(/income band, household size, source, date, receipt hash, approver/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /bank login or account numbers, statements and transactions, employer details/,
      ),
    ).toBeInTheDocument();
  });

  it('hides household names in summary mode, handles stale, and uses plain popup.source', () => {
    render(
      <EligibilityGridProvider
        nonprofitId="np-1"
        actorUserId="sup-1"
        canAct
        initialOverview={buildOverview()}
        onOpenSendLink={vi.fn()}
        onOpenCard={vi.fn()}
      >
        <CardFace
          module={EMERGENCY_EXCEPTIONS_CARD}
          slot={makeSlot(EMERGENCY_EXCEPTIONS_CARD.card, 'wide', { visibility: 'summary' })}
        />
        <CardFace
          module={WHAT_WE_KEEP_CARD}
          slot={makeSlot(WHAT_WE_KEEP_CARD.card, '1x1', { visibility: 'summary' })}
          stale
        />
      </EligibilityGridProvider>,
    );

    expect(screen.queryByText('Exception Household 1')).not.toBeInTheDocument();
    expect(screen.getByText('4 14-day clock')).toBeInTheDocument();
    expect(screen.getByText('Totals only.')).toBeInTheDocument();

    for (const mod of [
      ELIGIBILITY_PASSES_CARD,
      EXPIRING_PROOFS_CARD,
      EMERGENCY_EXCEPTIONS_CARD,
      SOURCES_CARD,
      WHAT_WE_KEEP_CARD,
    ]) {
      expect(mod.popup.source).not.toMatch(
        /eligibility_passes|resident_consents|eligibility_receipts|document_requests|VERIFICATION_/,
      );
    }
  });
});
