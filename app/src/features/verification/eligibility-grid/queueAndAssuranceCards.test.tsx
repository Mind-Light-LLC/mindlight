import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { CardFace, cardSize, type CardSlot } from '@features/widgets';
import {
  computeAssuranceTierShares,
  computeEmergencyExceptions,
  computeExpiringProofs,
  computeVerificationQueueSummary,
  computeWalletPassCounts,
  type VerificationOverview,
} from '@api/domains/eligibilityVerification';
import { EligibilityGridProvider } from './eligibilityGridContext';
import {
  ASSURANCE_TIERS_CARD,
  PROGRAM_RULE_PACKS_CARD,
  VERIFICATION_QUEUE_CARD,
  WAITING_FOR_APPROVAL_CARD,
} from './queueAndAssuranceCards';

const NOW = new Date('2026-11-20T12:00:00Z');

function makeSlot(
  card: CardSlot['card'],
  sizeClass: CardSlot['sizeClass'] = 'large',
  overrides: Partial<CardSlot> = {},
): CardSlot {
  const size =
    sizeClass === '1x1'
      ? cardSize(1, 1)
      : sizeClass === 'wide'
        ? (overrides.size ?? cardSize(2, 1))
        : cardSize(2, 2);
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
  const receipts = [
    {
      id: 'rec-1',
      nonprofitId: 'np-1',
      householdId: 'hh-1',
      householdName: 'Alvarez Household',
      householdRestricted: false,
      applicantPersonId: 'p-1',
      enrollmentId: null,
      programId: 'prog-1',
      programName: 'Rent Relief',
      consentId: 'c-1',
      incomeBand: '<=50% AMI',
      incomeBasis: 'ami' as const,
      incomePercent: 40,
      householdSize: 3,
      assuranceTier: 1 as const,
      source: 'bank' as const,
      receiptHash: 'a'.repeat(64),
      status: 'pending' as const,
      approvedBy: null,
      approvedAt: null,
      expiresAt: null,
      revokedAt: null,
      decisionReason: null,
      createdBy: 'staff-1',
      createdAt: '2026-11-20T06:00:00Z',
      updatedAt: '2026-11-20T06:00:00Z',
    },
    {
      id: 'rec-2',
      nonprofitId: 'np-1',
      householdId: 'hh-2',
      householdName: 'Brooks Household',
      householdRestricted: false,
      applicantPersonId: 'p-2',
      enrollmentId: null,
      programId: 'prog-1',
      programName: 'Rent Relief',
      consentId: 'c-2',
      incomeBand: '<=80% AMI',
      incomeBasis: 'ami' as const,
      incomePercent: 65,
      householdSize: 2,
      assuranceTier: 1 as const,
      source: 'payroll' as const,
      receiptHash: 'b'.repeat(64),
      status: 'approved' as const,
      approvedBy: 'sup-1',
      approvedAt: '2026-11-15T00:00:00Z',
      expiresAt: '2027-02-15T00:00:00Z',
      revokedAt: null,
      decisionReason: null,
      createdBy: 'staff-1',
      createdAt: '2026-11-15T00:00:00Z',
      updatedAt: '2026-11-15T00:00:00Z',
    },
  ];
  const documentRequests = [
    {
      id: 'doc-rev',
      nonprofitId: 'np-1',
      personId: 'p-3',
      householdId: 'hh-3',
      enrollmentId: null,
      checklistItemId: null,
      documentKind: 'income_verification',
      label: 'Income verification',
      status: 'received' as const,
      linkTokenSha256: 'c'.repeat(64),
      linkExpiresAt: '2026-11-27T00:00:00Z',
      storagePath: 'docs/p-3.pdf',
      requestedBy: 'staff-1',
      requestedAt: '2026-11-19T00:00:00Z',
      receivedAt: '2026-11-20T01:00:00Z',
      decidedBy: null,
      decidedAt: null,
      decisionReason: null,
      createdAt: '2026-11-19T00:00:00Z',
      updatedAt: '2026-11-20T01:00:00Z',
    },
    {
      id: 'doc-req',
      nonprofitId: 'np-1',
      personId: 'p-4',
      householdId: 'hh-4',
      enrollmentId: null,
      checklistItemId: null,
      documentKind: 'income_verification',
      label: 'Income verification',
      status: 'requested' as const,
      linkTokenSha256: 'd'.repeat(64),
      linkExpiresAt: '2026-11-27T00:00:00Z',
      storagePath: null,
      requestedBy: 'staff-1',
      requestedAt: '2026-11-19T00:00:00Z',
      receivedAt: null,
      decidedBy: null,
      decidedAt: null,
      decisionReason: null,
      createdAt: '2026-11-19T00:00:00Z',
      updatedAt: '2026-11-19T00:00:00Z',
    },
  ];
  const incomeLimits = Array.from({ length: 5 }, (_, idx) => ({
    id: `lim-${idx}`,
    nonprofitId: 'np-1',
    programId: `prog-${idx}`,
    programName: `Program ${idx + 1}`,
    incomeBasis: 'ami' as const,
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
  return {
    receipts,
    passes: [],
    consents: [],
    incomeLimits,
    documentRequests,
    households: [],
    queue: computeVerificationQueueSummary(receipts, documentRequests, NOW),
    assuranceTiers: computeAssuranceTierShares(receipts, NOW),
    expiringProofs: computeExpiringProofs(receipts, documentRequests, NOW),
    emergencyExceptions: computeEmergencyExceptions(receipts, [], NOW),
    walletPasses: computeWalletPassCounts([], [], [], NOW),
  };
}

describe('queueAndAssuranceCards', () => {
  it('renders stencils with row/slice/footer open targets and zero inline writes on faces', () => {
    const openSpy = vi.fn();
    const overview = buildOverview();

    const { container } = render(
      <EligibilityGridProvider
        nonprofitId="np-1"
        actorUserId="sup-2"
        canAct
        initialOverview={overview}
        onOpenSendLink={vi.fn()}
        onOpenCard={vi.fn()}
      >
        <CardFace
          module={VERIFICATION_QUEUE_CARD}
          slot={makeSlot(VERIFICATION_QUEUE_CARD.card, 'large')}
          open={openSpy}
        />
        <CardFace
          module={WAITING_FOR_APPROVAL_CARD}
          slot={makeSlot(WAITING_FOR_APPROVAL_CARD.card, '1x1')}
          open={openSpy}
        />
        <CardFace
          module={ASSURANCE_TIERS_CARD}
          slot={makeSlot(ASSURANCE_TIERS_CARD.card, 'wide')}
          open={openSpy}
        />
        <CardFace
          module={PROGRAM_RULE_PACKS_CARD}
          slot={makeSlot(PROGRAM_RULE_PACKS_CARD.card, 'large')}
          open={openSpy}
        />
      </EligibilityGridProvider>,
    );

    expect(screen.getByText(/1 ready to approve · 2 in progress/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Resend' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Alvarez Household/i }));
    expect(openSpy).toHaveBeenCalledWith({ item: 'rec-1' });

    expect(screen.getByText('Nothing counts until a named person approves')).toBeInTheDocument();
    expect(container.querySelector('[data-variant="donut"] svg')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Tier 1 \(source\)/i }));
    expect(openSpy).toHaveBeenCalledWith({ category: 'tier-1' });

    fireEvent.click(screen.getByRole('button', { name: /Program 1/i }));
    expect(openSpy).toHaveBeenCalledWith({ item: 'lim-0' });
    fireEvent.click(screen.getByRole('button', { name: 'Edit rules' }));
    expect(openSpy).toHaveBeenCalledWith(undefined);
  });

  it('hides inline Edit rules at 2x1, supports 4x1/1x1/summary/stale/empty states, and uses plain popup.source', () => {
    const overview = buildOverview();

    const { rerender } = render(
      <EligibilityGridProvider
        nonprofitId="np-1"
        actorUserId="sup-2"
        canAct
        initialOverview={overview}
        onOpenSendLink={vi.fn()}
        onOpenCard={vi.fn()}
      >
        <CardFace
          module={PROGRAM_RULE_PACKS_CARD}
          slot={makeSlot(PROGRAM_RULE_PACKS_CARD.card, 'wide')}
          open={vi.fn()}
        />
      </EligibilityGridProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Edit rules' })).not.toBeInTheDocument();

    rerender(
      <EligibilityGridProvider
        nonprofitId="np-1"
        actorUserId="sup-2"
        canAct
        initialOverview={overview}
        onOpenSendLink={vi.fn()}
        onOpenCard={vi.fn()}
      >
        <CardFace
          module={VERIFICATION_QUEUE_CARD}
          slot={makeSlot(VERIFICATION_QUEUE_CARD.card, 'wide', {
            size: cardSize(4, 1),
            visibility: 'summary',
          })}
        />
        <CardFace
          module={ASSURANCE_TIERS_CARD}
          slot={makeSlot(ASSURANCE_TIERS_CARD.card, 'wide', { visibility: 'summary' })}
        />
        <CardFace
          module={PROGRAM_RULE_PACKS_CARD}
          slot={makeSlot(PROGRAM_RULE_PACKS_CARD.card, '1x1', { visibility: 'summary' })}
          stale
        />
      </EligibilityGridProvider>,
    );

    expect(screen.queryByText('Alvarez Household')).not.toBeInTheDocument();
    expect(screen.queryByText('Program 1')).not.toBeInTheDocument();
    expect(screen.getAllByText('Totals only.').length).toBeGreaterThanOrEqual(2);

    const { result } = renderHook(() => VERIFICATION_QUEUE_CARD.useCardState(), {
      wrapper: ({ children }) => (
        <EligibilityGridProvider
          nonprofitId={null}
          actorUserId={null}
          canAct={false}
          stale={{ updated: '2 hours ago' }}
          onOpenSendLink={vi.fn()}
          onOpenCard={vi.fn()}
        >
          {children}
        </EligibilityGridProvider>
      ),
    });
    expect(result.current.status).toBe('empty');

    for (const mod of [
      VERIFICATION_QUEUE_CARD,
      WAITING_FOR_APPROVAL_CARD,
      ASSURANCE_TIERS_CARD,
      PROGRAM_RULE_PACKS_CARD,
    ]) {
      expect(mod.popup.source).not.toMatch(
        /eligibility_receipts|document_requests|program_income_limits/,
      );
    }
  });
});
