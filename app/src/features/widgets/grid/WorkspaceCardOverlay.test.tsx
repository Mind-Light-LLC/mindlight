import { act, render, screen } from '@testing-library/react';
import { HandCoins } from 'lucide-react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { cardRegistry, type CardModule } from './cardModule';
import { createLocalCardLayoutStore } from './cardLayoutStore';
import { cardSize as s, defineCard } from './cardSizes';
import { WorkspaceCardOverlay, resolveExpandedStencilGate } from './WorkspaceCardOverlay';
import { WorkspaceCardPage } from './WorkspaceCardPage';
import { expandedFixtures } from './stencils/expanded/expandedStencilFixtures';
import {
  EXPANDED_STENCIL_TEST_ORG_ID,
  isExpandedStencilPreviewOrg,
} from './stencils/expanded/expandedStencilFlag';

const card = defineCard({
  page: 'finances',
  group: 'money-totals',
  key: 'payables',
  title: 'Bills to approve',
  hasSummaryFace: true,
  size: { min: s(1, 1), max: s(4, 2), presets: [s(2, 2)], defaultSize: s(2, 2) },
});

const queue = expandedFixtures(false)['action-queue'];

const payables: CardModule = {
  card,
  icon: HandCoins,
  popup: { size: 'wide' },
  useCardState: () => ({ status: 'ready' }),
  stencil: {
    kind: 'figure',
    useModel: () => ({ value: { display: '$11,400' }, line: '3 bills waiting' }),
  },
  expanded: { kind: 'action-queue', shape: 'ledger', useModel: () => queue },
};

const viewer = { tier: 0, role: 'owner' } as const;

function overlay(module: CardModule | null) {
  return render(
    <WorkspaceCardOverlay
      module={module}
      from={null}
      viewer={viewer}
      orgKey="customer-org"
      onClose={() => {}}
      onBack={() => {}}
      onOpen={() => {}}
      canonicalWorkbench={false}
    />,
  );
}

beforeEach(() => {
  resetOverlayRuntime();
  window.localStorage.clear();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

describe('the grid gate', () => {
  it('enables the test nonprofit and previews and stays off for customer orgs', () => {
    expect(EXPANDED_STENCIL_TEST_ORG_ID).toBe('aa8145c3-81e8-4457-b148-d1b5ca55a65e');
    expect(isExpandedStencilPreviewOrg(EXPANDED_STENCIL_TEST_ORG_ID, false)).toBe(true);
    expect(isExpandedStencilPreviewOrg('mind-light-test-nonprofit', false)).toBe(true);
    expect(isExpandedStencilPreviewOrg('preview', false)).toBe(true);
    expect(isExpandedStencilPreviewOrg('customer-org', false)).toBe(false);
    expect(isExpandedStencilPreviewOrg(null, false)).toBe(false);
    expect(isExpandedStencilPreviewOrg('customer-org', true)).toBe(true);
  });

  it('defaults resolveExpandedStencilGate to true under D-2026-12-12a', () => {
    expect(resolveExpandedStencilGate('customer-org')).toBe(true);
    expect(resolveExpandedStencilGate(EXPANDED_STENCIL_TEST_ORG_ID, false)).toBe(false);
  });
});

describe('WorkspaceCardOverlay', () => {
  it('renders nothing when no module is open', () => {
    overlay(null);
    expect(screen.queryByTestId('expanded-stencil-layer')).toBeNull();
  });

  it('always opens a card through ExpandedStencilSurface as the sole card-open surface', () => {
    overlay(payables);
    expect(screen.getByTestId('expanded-stencil-layer')).toBeInTheDocument();
    expect(screen.getByTestId('expanded-action-queue')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('enforces view-only in place: no writes, and the read-only note', () => {
    overlay({ ...payables, viewOnly: () => 'Finance' });
    expect(screen.getByTestId('expanded-readonly-note')).toHaveTextContent('Finance can act');
    expect(screen.queryByRole('button', { name: 'Approve payment' })).toBeNull();
  });
});

describe('WorkspaceCardPage in-place expansion', () => {
  it('keeps the page header and brief while the expanded surface opens over the grid', async () => {
    render(
      <WorkspaceCardPage
        registry={cardRegistry('finances', [payables])}
        defaults={['payables']}
        store={createLocalCardLayoutStore()}
        orgKey={EXPANDED_STENCIL_TEST_ORG_ID}
        viewer={viewer}
        label="Finances cards"
        openCard="payables"
        onOpenCardChange={() => {}}
        title="Finances"
        brief="Three bills are waiting on you."
      />,
    );
    await act(() => Promise.resolve());
    expect(screen.getByRole('heading', { level: 1, name: 'Finances' })).toBeInTheDocument();
    expect(screen.getByText('Three bills are waiting on you.')).toBeInTheDocument();
    expect(screen.getByTestId('expanded-stencil-layer')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
