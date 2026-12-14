import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import {
  ExpandedStencilSurface,
  assertZeroBubbleOverflow,
  type ExpandedStencilContext,
  type StencilCardModule,
} from '@features/widgets';
import type { VerificationOverview } from '@api/domains/eligibilityVerification';
import { EligibilityGridProvider } from './eligibilityGridContext';
import {
  ELIGIBILITY_PASSES_CARD,
  EMERGENCY_EXCEPTIONS_CARD,
  EXPIRING_PROOFS_CARD,
  SOURCES_CARD,
  WHAT_WE_KEEP_CARD,
} from './passesAndPrivacyCards';
import {
  ASSURANCE_TIERS_CARD,
  PROGRAM_RULE_PACKS_CARD,
  VERIFICATION_QUEUE_CARD,
  WAITING_FOR_APPROVAL_CARD,
} from './queueAndAssuranceCards';

const STRESS_HOUSEHOLD =
  'Hernandez-Alvarez Extended Multigenerational Family Household of East Sacramento County';

const STRESS_PROGRAM =
  'Regional Emergency Food Assistance & Winter Utility Stabilization Program Pack';

function makeOverview(stress = false): VerificationOverview {
  const hhName = stress ? STRESS_HOUSEHOLD : 'Rivera Household';
  const progName = stress ? STRESS_PROGRAM : 'Pantry Box';
  return {
    households: [
      {
        id: 'hh-1',
        displayName: hhName,
        declaredSize: 4,
        headPersonId: 'p-1',
        restricted: false,
      },
    ],
    receipts: [
      {
        id: 'rec-1',
        householdId: 'hh-1',
        householdName: hhName,
        householdRestricted: false,
        applicantPersonId: 'p-1',
        source: 'bank',
        assuranceTier: 1,
        incomeBand: 'Under 185% FPL',
        incomeBasis: 'fpl',
        incomePercent: 160,
        householdSize: 4,
        status: 'pending',
        createdBy: 'staff-2',
        approvedBy: null,
        approvedAt: null,
        expiresAt: '2026-12-20T00:00:00Z',
        createdAt: '2026-12-01T00:00:00Z',
      },
      {
        id: 'rec-2',
        householdId: 'hh-1',
        householdName: hhName,
        householdRestricted: false,
        applicantPersonId: 'p-1',
        source: 'self_attestation',
        assuranceTier: 3,
        incomeBand: 'Under 200% FPL',
        incomeBasis: 'fpl',
        incomePercent: 180,
        householdSize: 4,
        status: 'approved',
        createdBy: 'staff-2',
        approvedBy: 'staff-1',
        approvedAt: '2026-12-01T00:00:00Z',
        expiresAt: '2026-12-18T00:00:00Z',
        createdAt: '2026-12-01T00:00:00Z',
      },
    ],
    documentRequests: [
      {
        id: 'req-1',
        householdId: 'hh-1',
        personId: 'p-1',
        status: 'requested',
        requestedBy: 'staff-2',
        createdAt: '2026-12-05T00:00:00Z',
      },
    ],
    passes: [],
    consents: [],
    incomeLimits: [
      {
        id: 'lim-1',
        programId: 'prog-1',
        programName: progName,
        incomeBasis: 'fpl',
        maxPercent: 200,
        proofValidDays: 90,
      },
    ],
    queue: { readyToApproveCount: 1, waitingOnResidentCount: 1, totalQueueCount: 2 },
    assuranceTiers: {
      verifiedHouseholds: 10,
      tier1Source: 60,
      tier1SourceCount: 6,
      tier2Documents: 30,
      tier2DocumentsCount: 3,
      tier3SelfAttested: 10,
      tier3SelfAttestedCount: 1,
    },
    expiringProofs: {
      expiringIn14DaysCount: 1,
      renewalTextsSentCount: 1,
      renewedCount: 2,
      receipts: [
        {
          id: 'rec-2',
          householdId: 'hh-1',
          householdName: hhName,
          householdRestricted: false,
          applicantPersonId: 'p-1',
          source: 'document',
          assuranceTier: 2,
          incomeBand: 'Under 200% FPL',
          incomeBasis: 'fpl',
          incomePercent: 180,
          householdSize: 4,
          status: 'approved',
          createdBy: 'staff-2',
          approvedBy: 'staff-1',
          approvedAt: '2026-10-01T00:00:00Z',
          expiresAt: '2026-12-20T00:00:00Z',
          createdAt: '2026-10-01T00:00:00Z',
        },
      ],
    },
    emergencyExceptions: {
      openCount: 1,
      overdueCount: 0,
      items: [
        {
          receiptId: 'rec-2',
          householdId: 'hh-1',
          householdName: hhName,
          placedAt: '2026-12-02T00:00:00Z',
          daysLeft: 6,
          overdue: false,
          signingSupervisorId: null,
        },
      ],
    },
    walletPasses: {
      apple: 12,
      google: 8,
      link: 5,
      totalActive: 25,
      partnerReusesThisMonth: 4,
    },
  };
}

const ALL_ELIGIBILITY_CARDS: readonly [string, StencilCardModule, string][] = [
  ['verification-queue', VERIFICATION_QUEUE_CARD, 'action-queue'],
  ['waiting-for-approval', WAITING_FOR_APPROVAL_CARD, 'action-queue'],
  ['assurance-tiers', ASSURANCE_TIERS_CARD, 'graph-explorer'],
  ['program-rule-packs', PROGRAM_RULE_PACKS_CARD, 'dossier-split'],
  ['eligibility-passes', ELIGIBILITY_PASSES_CARD, 'dossier-split'],
  ['expiring-proofs', EXPIRING_PROOFS_CARD, 'action-queue'],
  ['emergency-exceptions', EMERGENCY_EXCEPTIONS_CARD, 'action-queue'],
  ['sources', SOURCES_CARD, 'media-gallery'],
  ['what-we-keep', WHAT_WE_KEEP_CARD, 'dossier-split'],
];

function renderCard(
  mod: StencilCardModule,
  opts: { stress?: boolean; visibility?: 'full' | 'summary' } = {},
) {
  const ctx: ExpandedStencilContext = {
    card: mod.card,
    page: 'verification',
    visibility: opts.visibility ?? 'full',
    collapse: vi.fn(),
    open: vi.fn(),
  };
  return render(
    <EligibilityGridProvider
      nonprofitId="np-1"
      actorUserId="staff-1"
      canAct={true}
      initialOverview={makeOverview(opts.stress)}
      onOpenSendLink={vi.fn()}
      onOpenCard={vi.fn()}
    >
      <ExpandedStencilSurface
        stencil={mod.expanded!}
        context={ctx}
        title={mod.card.title}
        icon={mod.icon}
        page="verification"
        motion="settled"
      />
    </EligibilityGridProvider>,
  );
}

describe('eligibility-grid expanded stencils', () => {
  it.each(ALL_ELIGIBILITY_CARDS)(
    'renders %s (%s) with zero bubble overflow under real and stress data',
    (_key, mod, expectedKind) => {
      expect(mod.expanded?.kind).toBe(expectedKind);
      expect(mod.Popup).toBeUndefined();

      const first = renderCard(mod, { stress: false });
      assertZeroBubbleOverflow(screen.getByTestId('expanded-stencil-layer'));
      first.unmount();

      renderCard(mod, { stress: true });
      assertZeroBubbleOverflow(screen.getByTestId('expanded-stencil-layer'));
    },
  );

  it('asks for human confirmation before approving a receipt and hides names at summary visibility', () => {
    const first = renderCard(VERIFICATION_QUEUE_CARD, { stress: false });
    const layer = screen.getByTestId('expanded-stencil-layer');
    fireEvent.click(within(layer).getByRole('button', { name: 'Approve' }));
    expect(
      screen.getByRole('group', { name: /Approve eligibility receipt for Rivera Household/ }),
    ).toBeInTheDocument();
    first.unmount();

    renderCard(VERIFICATION_QUEUE_CARD, { stress: false, visibility: 'summary' });
    expect(screen.queryByText('Rivera Household')).toBeNull();
    expect(screen.getByText('Household #1')).toBeInTheDocument();
  });
});
