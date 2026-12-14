import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AssistanceRequest } from '@api/domains/disbursements';
import type { DisbursementsBorrowedSnapshot } from '@features/financials';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { createLocalCardLayoutStore } from '../cardLayoutStore';
import { cardRegistry } from '../cardModule';
import { WorkspaceCardPage } from '../WorkspaceCardPage';
import rawLiheap from './blueprints/liheap-verification.json';
import { createListCardModule } from './createListCardModule';
import {
  mapLiheapBlueprintCard,
  stageRequestDocumentsAction,
  type LiheapMapperOptions,
} from './models/liheapModel';
import { packToPlan } from './packToPlan';
import { parseBlueprint } from './parseBlueprint';
import { renderBrief } from './renderBrief';

const LIHEAP_BLUEPRINT = parseBlueprint(rawLiheap);

function renderLiheapPage(
  options: LiheapMapperOptions = {},
  onAction?: (actionId: string, rowId?: string) => void,
) {
  const plan = packToPlan(LIHEAP_BLUEPRINT);
  const modules = LIHEAP_BLUEPRINT.cards.map((card) =>
    createListCardModule({
      card,
      blueprint: LIHEAP_BLUEPRINT,
      model: mapLiheapBlueprintCard(card, LIHEAP_BLUEPRINT, options),
      onAction: (actionId, rowId) => {
        if (actionId === 'request_documents' && rowId) {
          stageRequestDocumentsAction(rowId);
        }
        onAction?.(actionId, rowId);
      },
    }),
  );
  const registry = cardRegistry('programs', modules);
  return render(
    <WorkspaceCardPage
      label="LIHEAP Verification cards"
      title={LIHEAP_BLUEPRINT.workspace.name}
      subtitle={LIHEAP_BLUEPRINT.workspace.subtitle}
      brief={renderBrief(LIHEAP_BLUEPRINT.workspace.intro)}
      registry={registry}
      defaults={plan.seeds}
      orgKey="liheap-test-org"
      viewer={{ tier: options.viewer?.tier ?? 0 }}
      store={createLocalCardLayoutStore(() => null)}
    />,
  );
}

beforeEach(() => {
  resetOverlayRuntime();
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => 1200);
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('LIHEAP Verification page rendering', () => {
  it('renders all 5 cards with board numbers, avatar pairs, Locked pills, and two-button dashed card', () => {
    const onAction = vi.fn();
    renderLiheapPage({ viewer: { tier: 0, isAuditor: false } }, onAction);

    const grid = screen.getByRole('list', { name: 'LIHEAP Verification cards' });
    const titles = within(grid)
      .getAllByRole('listitem')
      .map((cell) => within(cell).getByRole('heading').textContent);
    expect(titles).toEqual([
      'Applications by stage',
      'Verifications expiring',
      'Assistance paid vs allocation',
      'Payment proof',
      'Weatherization referrals',
    ]);

    // Card 1: Applications by stage
    expect(screen.getByText('233')).toBeInTheDocument();
    expect(screen.getByText('approved')).toBeInTheDocument();
    expect(screen.getByText('14 approved, not paid yet')).toBeInTheDocument();
    expect(screen.getByText('410 · 100%')).toBeInTheDocument();
    expect(screen.getByText('233 · $651,200')).toBeInTheDocument();
    expect(screen.getByText('219 · $612,000')).toBeInTheDocument();

    // Card 2: Verifications expiring
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('expire by Dec 16')).toBeInTheDocument();
    expect(screen.getByText('These 4 have no document request out yet.')).toBeInTheDocument();
    expect(screen.getByText('Income details: eligibility staff only')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Request documents for A-/ })).toHaveLength(4);

    // Card 3: Assistance paid vs allocation
    expect(screen.getByText('$612,000')).toBeInTheDocument();
    expect(screen.getByText('paid to utilities')).toBeInTheDocument();
    expect(screen.getByText('$488,000 left')).toBeInTheDocument();
    expect(screen.getByText('$612,000 of $1,100,000 · 56%')).toBeInTheDocument();

    // Card 4: Payment proof with avatar pairs and Locked pills
    expect(screen.getByText('219')).toBeInTheDocument();
    expect(screen.getByText('payments')).toBeInTheDocument();
    expect(screen.getByText('Nothing missing')).toBeInTheDocument();
    expect(screen.getByText('and 215 more, back to Oct 14')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Approved by Marisol Ortega and Daniel Kim' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Approved by Ruth Tanaka and Grace Whitfield' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Locked')).toHaveLength(4);

    // Card 5: Weatherization referrals dashed card without in-card CTA buttons
    expect(screen.getByText("Phil can't show this yet")).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create a Referrals list' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Import a spreadsheet' })).toBeNull();
  });

  it('stages a draft-only open-phil event on Request documents click and hides buttons for auditors', () => {
    const events: CustomEvent[] = [];
    const listener = (e: Event) => events.push(e as CustomEvent);
    window.addEventListener('open-phil', listener);

    const { unmount } = renderLiheapPage({ viewer: { tier: 4, isAuditor: false } });
    fireEvent.click(screen.getByRole('button', { name: 'Request documents for A-1182' }));
    expect(events).toHaveLength(1);
    expect(events[0]?.detail).toMatchObject({
      modeKey: 'home',
      submitImmediately: true,
    });
    expect(String(events[0]?.detail?.prompt)).toContain('A-1182');
    expect(String(events[0]?.detail?.prompt)).toContain('send nothing until I approve it');

    window.removeEventListener('open-phil', listener);
    unmount();

    renderLiheapPage({ viewer: { tier: 2, isAuditor: true } });
    expect(screen.queryByRole('button', { name: /^Request documents for A-/ })).toBeNull();
    expect(screen.getByText('Income details: eligibility staff only')).toBeInTheDocument();
  });

  it('renders Missing pill and warn head pill when a paid request lacks an approved receipt', () => {
    const paidNoReceipt: AssistanceRequest = {
      id: 'P-0999',
      nonprofitId: 'np-1',
      householdId: 'hh-1',
      householdName: 'Hidden Resident',
      householdRestricted: true,
      enrollmentId: null,
      programId: 'prog-1',
      receiptId: 'rcpt-superseded',
      fundId: 'fund-liheap',
      fundName: 'LIHEAP fund',
      fundExpiresAt: '2027-09-30',
      fundRestrictionType: 'temporarily_restricted',
      fundBalanceDollars: 488_000,
      payeeKind: 'utility',
      payeeName: 'Utility Co',
      payeeVendorId: 'v-1',
      payeeVendorW9Status: 'verified',
      amountCents: 180_000,
      currency: 'USD',
      purpose: 'LIHEAP assistance',
      status: 'paid',
      requestedBy: 'u-mo',
      approvedBy: 'u-dk',
      approvedAt: '2026-12-01T10:00:00Z',
      paidAt: '2026-12-01T12:00:00Z',
      decisionReason: null,
      createdAt: '2026-11-30T10:00:00Z',
      updatedAt: '2026-12-01T12:00:00Z',
    };
    const snapshot: DisbursementsBorrowedSnapshot = {
      state: 'ready',
      errorMessage: null,
      retry: async () => undefined,
      model: {
        requests: [],
        stagedCount: 0,
        stagedDollars: 0,
        readyCount: 0,
        blockedCount: 0,
        blockingBreakdown: [],
        approvalTrailRows: [],
        proofBackedFunds: [
          {
            fundId: 'fund-liheap',
            fundName: 'LIHEAP fund',
            spentDollars: 612_000,
            awardDollars: 1_100_000,
            spentPercent: 56,
            proofBackedPercent: 0,
          },
        ],
        clawbackRisk: {
          atRiskAmountCents: 0,
          atRiskCount: 0,
          windowDays: 30,
          earliestExpiry: null,
          items: [],
        },
        waitingOnSecondApprover: { count: 0, totalAmountCents: 0, items: [] },
        drawdownPacket: {
          paidCount: 1,
          paidAmountCents: 180_000,
          proofBackedCount: 0,
          proofBackedPercent: 0,
          readyForDrawdown: false,
        },
        payees: { totalPayees: 1, w9ReadyCount: 1, w9MissingCount: 0, missingPayees: [] },
      },
      overview: {
        requests: [paidNoReceipt],
        evaluatedRequests: [],
        stagedAmountCents: 0,
        stagedCount: 0,
        blockedCount: 0,
        readyCount: 0,
        clawbackRisk: {
          atRiskAmountCents: 0,
          atRiskCount: 0,
          windowDays: 30,
          earliestExpiry: null,
          items: [],
        },
        waitingOnSecondApprover: { count: 0, totalAmountCents: 0, items: [] },
        drawdownPacket: {
          paidCount: 1,
          paidAmountCents: 180_000,
          proofBackedCount: 0,
          proofBackedPercent: 0,
          readyForDrawdown: false,
        },
        payees: { totalPayees: 1, w9ReadyCount: 1, w9MissingCount: 0, missingPayees: [] },
        households: [],
      },
    };

    renderLiheapPage({
      disbursements: snapshot,
      receiptStatusById: { 'rcpt-superseded': 'superseded' },
      teamDisplayNamesById: { 'u-mo': 'Marisol Ortega', 'u-dk': 'Daniel Kim' },
    });
    expect(screen.getByText('1 missing proof')).toBeInTheDocument();
    expect(screen.getByText('Missing')).toBeInTheDocument();
    expect(screen.queryByText('Locked')).toBeNull();
    expect(screen.queryByText('Hidden Resident')).toBeNull();
  });
});
