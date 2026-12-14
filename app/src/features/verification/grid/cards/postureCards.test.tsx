import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import {
  CardFace,
  ExpandedStencilSurface,
  assertZeroBubbleOverflow,
  cardSize,
  type CardSlot,
  type ExpandedStencilContext,
} from '@features/widgets';
import { CompliancePageDataValue } from '../data/compliancePageContext';
import { compliancePageFixture, fixtureObligation } from '../data/compliancePageFixture';
import { summarize } from '@mindlight/compliance';
import {
  ComplianceCardDoorsProvider,
  OBLIGATIONS_CARD,
  WHERE_YOU_OPERATE_CARD,
  faceToCardState,
  isObligationsSubTab,
  jurisdictionSummary,
} from './postureCards';

const STRESS_TITLE =
  'Metropolitan Community Housing & Regional Food Security Coalition Annual Compliance Filing';

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-1', email: 'ana@example.org' } }),
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({ profile: { full_name: 'Ana Rivera' } }),
}));

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({
    nonprofit: {
      id: 'org-fixture',
      name: 'Harbor Civic Arts',
      jurisdiction_code: 'US',
      state: 'CA',
    },
    team: [],
  }),
}));

function makeSlot(
  card: CardSlot['card'],
  sizeClass: CardSlot['sizeClass'] = 'large',
  overrides: Partial<CardSlot> = {},
): CardSlot {
  const size =
    sizeClass === '1x1' ? cardSize(1, 1) : sizeClass === 'wide' ? cardSize(2, 1) : card.defaultSize;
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

function makeExpandedContext(
  card: CardSlot['card'],
  overrides: Partial<ExpandedStencilContext> = {},
): ExpandedStencilContext {
  return {
    card,
    page: 'verification',
    visibility: 'full',
    collapse: vi.fn(),
    open: vi.fn(),
    ...overrides,
  };
}

describe('postureCards', () => {
  it('maps face states to CardState cleanly', () => {
    const retry = vi.fn();
    expect(faceToCardState({ state: 'loading' }, retry)).toEqual({ status: 'loading' });
    expect(faceToCardState({ state: 'failed', sentence: 'Failed' }, retry)).toEqual({
      status: 'error',
      retry,
    });
    expect(faceToCardState({ state: 'empty', sentence: 'Empty' }, retry)).toMatchObject({
      status: 'empty',
      title: 'Nothing on record',
      message: 'Empty',
      action: { label: 'Open verification' },
    });
    expect(faceToCardState({ state: 'hidden' }, retry)).toMatchObject({
      status: 'empty',
      title: 'Record model is off',
      message: 'Turn on the organization record to view this card.',
      action: { label: 'Open organization settings' },
    });
    expect(faceToCardState({ state: 'ready', count: 1 }, retry)).toEqual({ status: 'ready' });
    expect(isObligationsSubTab('restricted-funds')).toBe(true);
    expect(isObligationsSubTab('identity')).toBe(false);
  });

  it('renders Obligations closed checklist stencil and Where you operate figure stencil', () => {
    const data = compliancePageFixture();
    const openSpy = vi.fn();
    const { rerender } = render(
      <CompliancePageDataValue value={data}>
        <CardFace
          module={OBLIGATIONS_CARD}
          slot={makeSlot(OBLIGATIONS_CARD.card, 'large')}
          open={openSpy}
        />
      </CompliancePageDataValue>,
    );
    expect(screen.getByText('Federal filing')).toBeInTheDocument();
    expect(screen.getByText('Governance')).toBeInTheDocument();

    rerender(
      <CompliancePageDataValue value={data}>
        <CardFace
          module={WHERE_YOU_OPERATE_CARD}
          slot={makeSlot(WHERE_YOU_OPERATE_CARD.card, '1x1')}
          open={openSpy}
        />
      </CompliancePageDataValue>,
    );
    expect(screen.getByText('Federal + state')).toBeInTheDocument();
    expect(jurisdictionSummary({ jurisdiction_code: 'US', state: 'CA' }).ok).toBe(true);

    const { result } = renderHook(() => WHERE_YOU_OPERATE_CARD.useCardState(), {
      wrapper: ({ children }) => (
        <CompliancePageDataValue value={compliancePageFixture({ nonprofit: null })}>
          {children}
        </CompliancePageDataValue>
      ),
    });
    expect(result.current.status).toBe('empty');
  });

  it('renders Obligations expanded graph-explorer (gantt) with zero bubble overflow under stress text', () => {
    const data = compliancePageFixture({
      nonprofit: {
        id: 'org-fixture',
        name: STRESS_TITLE,
        jurisdiction_code: 'US',
        state: 'CA',
      },
      posture: {
        jurisdiction: 'US-CA',
        evaluatedAt: '2026-06-01T00:00:00Z',
        obligations: [
          fixtureObligation('f1', 'filing', 'met'),
          fixtureObligation('g1', 'governance', 'unmet'),
        ],
        summary: summarize(
          [
            fixtureObligation('f1', 'filing', 'met'),
            fixtureObligation('g1', 'governance', 'unmet'),
          ],
          new Date('2026-06-01T00:00:00Z'),
        ),
      },
    });
    expect(OBLIGATIONS_CARD.expanded?.kind).toBe('graph-explorer');
    expect(OBLIGATIONS_CARD.expanded?.shape).toBe('wide');
    expect(OBLIGATIONS_CARD.Popup).toBeUndefined();

    render(
      <CompliancePageDataValue value={data}>
        <ComplianceCardDoorsProvider
          value={{ initialObligationsTab: 'filing', onOpenSurface: vi.fn() }}
        >
          <ExpandedStencilSurface
            stencil={OBLIGATIONS_CARD.expanded!}
            context={makeExpandedContext(OBLIGATIONS_CARD.card)}
            title={OBLIGATIONS_CARD.card.title}
            icon={OBLIGATIONS_CARD.icon}
            page="verification"
            motion="settled"
          />
        </ComplianceCardDoorsProvider>
      </CompliancePageDataValue>,
    );

    const layer = screen.getByTestId('expanded-stencil-layer');
    expect(screen.getByTestId('expanded-graph-explorer')).toBeInTheDocument();
    assertZeroBubbleOverflow(layer);

    fireEvent.click(screen.getByRole('button', { name: 'Governance' }));
    expect(screen.getByTestId('expanded-graph-explorer')).toBeInTheDocument();
  });

  it('renders Where you operate expanded dossier-split with zero bubble overflow and summary redaction', () => {
    const data = compliancePageFixture({
      nonprofit: {
        id: 'org-fixture',
        name: STRESS_TITLE,
        jurisdiction_code: 'US',
        state: 'CA',
      },
    });
    expect(WHERE_YOU_OPERATE_CARD.expanded?.kind).toBe('dossier-split');
    expect(WHERE_YOU_OPERATE_CARD.expanded?.shape).toBe('wide');
    expect(WHERE_YOU_OPERATE_CARD.Popup).toBeUndefined();

    const { rerender } = render(
      <CompliancePageDataValue value={data}>
        <ExpandedStencilSurface
          stencil={WHERE_YOU_OPERATE_CARD.expanded!}
          context={makeExpandedContext(WHERE_YOU_OPERATE_CARD.card)}
          title={WHERE_YOU_OPERATE_CARD.card.title}
          icon={WHERE_YOU_OPERATE_CARD.icon}
          page="verification"
          motion="settled"
        />
      </CompliancePageDataValue>,
    );

    const layer = screen.getByTestId('expanded-stencil-layer');
    expect(screen.getByTestId('expanded-dossier-split')).toBeInTheDocument();
    assertZeroBubbleOverflow(layer);
    expect(within(layer).getByText('CA AG Registry (Form RRF-1)')).toBeInTheDocument();

    rerender(
      <CompliancePageDataValue value={data}>
        <ExpandedStencilSurface
          stencil={WHERE_YOU_OPERATE_CARD.expanded!}
          context={makeExpandedContext(WHERE_YOU_OPERATE_CARD.card, { visibility: 'summary' })}
          title={WHERE_YOU_OPERATE_CARD.card.title}
          icon={WHERE_YOU_OPERATE_CARD.icon}
          page="verification"
          motion="settled"
        />
      </CompliancePageDataValue>,
    );
    expect(screen.queryByRole('button', { name: 'Draft renewal note' })).toBeNull();
  });
});
