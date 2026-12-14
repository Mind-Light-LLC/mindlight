import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ExpandedStencilSurface,
  assertZeroBubbleOverflow,
  type CardModule,
  type ExpandedStencilContext,
} from '@features/widgets';
import { CampaignsPageDataValue } from '../data/CampaignsPageDataProvider';
import { campaignsPageFixture, type CampaignsPageData } from '../data/campaignsPageData';
import { CampaignsCardHostProvider, type CampaignsCardHostValue } from './campaignsCardHost';
import {
  CAMPAIGNS_CARD_MODULES,
  CASE_CARD,
  GIFT_RANGE_CARD,
  QUIET_PHASE_CARD,
  RAISED_CARD,
  TIMELINE_CARD,
} from './campaignsCards';

const mocks = vi.hoisted(() => ({
  updateCampaign: vi.fn(async () => ({ data: {}, error: null })),
  openSidePortal: vi.fn(),
}));

vi.mock('@api', () => ({
  campaignsApi: {
    update: mocks.updateCampaign,
  },
}));

vi.mock('@features/phil', () => ({
  OPEN_SIDE_PORTAL_EVENT: 'ml-open-side-portal',
  PHIL_UI_ACTION_EVENT: 'phil-ui-action',
  consumePhilUiActionHandoff: () => null,
  openSidePortal: mocks.openSidePortal,
}));

const STRESS_NAME =
  'Greater Sacramento Valley Community Food Security and Housing Capital Campaign';

function makeHost(overrides: Partial<CampaignsCardHostValue> = {}): CampaignsCardHostValue {
  return {
    now: new Date('2026-11-18T12:00:00Z'),
    planType: 'pro',
    nonprofit: { id: 'org-1', name: 'Harbor Stage' },
    rawCampaigns: [
      {
        id: 'camp-stage',
        name: 'Stage Door',
        status: 'active',
        goal: 1_200_000,
        creation_context: {
          quiet_phase_prospects: [
            {
              id: 'p-1',
              name: 'Elena Rostova Family Foundation',
              email: 'elena@rostova.org',
              askAmount: 300_000,
              stage: 'Identified',
            },
          ],
        },
      } as never,
    ],
    selectedCampaign: null,
    setSelectedCampaign: vi.fn(),
    userPermissions: {
      canCreateCampaigns: true,
      canEditCampaigns: true,
      canArchiveCampaigns: true,
      canDeleteCampaigns: true,
    },
    onNewCampaign: vi.fn(),
    onEditCampaign: vi.fn(),
    onViewGrants: vi.fn(),
    onArchive: vi.fn(),
    onDelete: vi.fn(),
    onOpenDocument: vi.fn(),
    onRecordPledge: vi.fn(),
    onOpenCard: vi.fn(),
    ...overrides,
  };
}

function renderCardExpanded(
  module: CardModule,
  opts: {
    data?: CampaignsPageData;
    host?: CampaignsCardHostValue;
    visibility?: 'full' | 'summary';
    readOnlyActor?: string | null;
  } = {},
) {
  if (!module.expanded) throw new Error(`Card ${module.card.key} is missing expanded stencil`);
  const data = opts.data ?? campaignsPageFixture();
  const host = opts.host ?? makeHost();
  const context: ExpandedStencilContext = {
    card: module.card,
    page: 'campaigns',
    visibility: opts.visibility ?? 'full',
    collapse: vi.fn(),
    open: vi.fn(),
    onDataMutated: vi.fn(),
    readOnlyActor: opts.readOnlyActor ?? null,
  };
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <CampaignsPageDataValue value={data}>
      <CampaignsCardHostProvider value={host}>{children}</CampaignsCardHostProvider>
    </CampaignsPageDataValue>
  );
  return {
    context,
    host,
    ...render(
      <ExpandedStencilSurface
        stencil={module.expanded}
        context={context}
        title={module.card.title}
        icon={module.icon}
        page="campaigns"
      />,
      { wrapper: Wrapper },
    ),
  };
}

function stressData(): CampaignsPageData {
  const base = campaignsPageFixture();
  const stressCampaign = {
    id: 'camp-stress',
    name: STRESS_NAME,
    status: 'active',
    goal: 12_450_000,
    startDate: '2026-01-01',
    endDate: '2028-12-31',
    document: { words: 4250, savedAt: '2026-11-10T17:00:00Z' },
  };
  return {
    ...base,
    campaigns: [stressCampaign],
    campaign: stressCampaign,
    giftTotals: { 'camp-stress': { received: 2_450_000, gifts: 142 } },
    pledges: [
      {
        campaign: STRESS_NAME,
        status: 'active',
        total_amount: 3_500_000,
        received_amount: 1_000_000,
      },
      {
        campaign: STRESS_NAME,
        status: 'active',
        total_amount: 1_250_000,
        received_amount: 250_000,
      },
    ],
  };
}

afterEach(() => {
  vi.clearAllMocks();
});

describe('Campaigns expanded stencils', () => {
  it('declares expanded stencils and no legacy Popup on all five cards', () => {
    expect(
      CAMPAIGNS_CARD_MODULES.map((m) => [m.card.key, m.expanded?.kind, m.expanded?.shape]),
    ).toEqual([
      ['raised', 'graph-explorer', 'wide'],
      ['gift-range', 'graph-explorer', 'wide'],
      ['case', 'creator-studio', 'wide'],
      ['quiet-phase', 'action-queue', 'ledger'],
      ['timeline', 'graph-explorer', 'wide'],
    ]);
    for (const mod of CAMPAIGNS_CARD_MODULES) {
      expect(mod.Popup).toBeUndefined();
    }
  });

  it.each([
    ['raised', RAISED_CARD, 'expanded-graph-explorer'],
    ['gift-range', GIFT_RANGE_CARD, 'expanded-graph-explorer'],
    ['case', CASE_CARD, 'expanded-creator-studio'],
    ['timeline', TIMELINE_CARD, 'expanded-graph-explorer'],
    ['quiet-phase', QUIET_PHASE_CARD, 'expanded-action-queue'],
  ] as const)(
    'renders %s through ExpandedStencilSurface with zero bubble overflow under long-text stress',
    (_key, mod, bodyTestId) => {
      const host = makeHost({
        rawCampaigns: [
          {
            id: 'camp-stress',
            name: STRESS_NAME,
            status: 'active',
            goal: 12_450_000,
            creation_context: {
              quiet_phase_prospects: [
                {
                  id: 'p-stress',
                  name: STRESS_NAME,
                  email: 'director@sacramentovalleycoalition.org',
                  askAmount: 3_500_000,
                  stage: 'Identified',
                },
              ],
            },
          } as never,
        ],
      });
      renderCardExpanded(mod, { data: stressData(), host });
      const layer = screen.getByTestId('expanded-stencil-layer');
      expect(screen.getByTestId(bodyTestId)).toBeInTheDocument();
      assertZeroBubbleOverflow(layer);
    },
  );

  it('hides prospect names and donor emails in summary visibility on quiet-phase', () => {
    renderCardExpanded(QUIET_PHASE_CARD, { visibility: 'summary' });
    expect(screen.queryByText(/Elena Rostova/)).toBeNull();
    expect(screen.queryByText(/elena@rostova\.org/)).toBeNull();
    expect(screen.getAllByText(/Totals only\./).length).toBeGreaterThan(0);
    assertZeroBubbleOverflow(screen.getByTestId('expanded-stencil-layer'));
  });

  it('requires confirmation before mutating campaign status on raised card', async () => {
    renderCardExpanded(RAISED_CARD);
    fireEvent.click(screen.getByRole('button', { name: 'Move to quiet phase' }));
    expect(mocks.updateCampaign).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Move to quiet phase' }));
    await waitFor(() => {
      expect(mocks.updateCampaign).toHaveBeenCalledWith('camp-stage', { status: 'draft' });
    });
  });

  it('hides write actions when readOnlyActor is set', () => {
    renderCardExpanded(QUIET_PHASE_CARD, { readOnlyActor: 'Development Director' });
    expect(screen.queryByRole('button', { name: 'Advance stage' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Record pledge' })).toBeNull();
  });
});
