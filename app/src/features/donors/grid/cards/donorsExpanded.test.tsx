import { render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ExpandedStencilSurface,
  assertZeroBubbleOverflow,
  type CardModule,
  type ExpandedStencilContext,
} from '@features/widgets';
import { DonorCardDataProvider } from '../data/DonorCardData';
import { DonorPeopleFromCardData, DonorsPageProvider } from '../data/cardHost';
import { DONORS_CARD_REGISTRY } from '../registry';

const { LONG_NAME, LONG_EMAIL, LONG_SUBJECT, hooks } = vi.hoisted(() => ({
  LONG_NAME:
    'Dr. Maximillian Bartholomew Fitzwilliam-Montgomery III of the Pacific Coast Philanthropic Foundation',
  LONG_EMAIL:
    'maximillian.bartholomew.fitzwilliam.montgomery.third@pacific-coast-philanthropic-endowment.example.org',
  LONG_SUBJECT:
    'Thank you so much for your extraordinary multi-year leadership contribution to the neighborhood food security initiative',
  hooks: {
    donorList: vi.fn(),
    approvals: vi.fn(),
    activity: vi.fn(),
    pledges: vi.fn(),
  },
}));

vi.mock('../../hooks/useDonorList', () => ({ useDonorList: hooks.donorList }));
vi.mock('../../donor-outreach-log/useOutreachApprovals', () => ({
  useOutreachApprovals: hooks.approvals,
}));
vi.mock('../../donor-outreach-log/useOutreachActivity', () => ({
  useOutreachActivity: hooks.activity,
}));
vi.mock('@hooks/usePledges', () => ({ usePledges: hooks.pledges }));
vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ isAdminOrFounder: true, expandedStencilV8Enabled: true }),
}));
vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-1' } }),
}));
vi.mock('../../donor-households/useDonorHouseholds', () => ({
  useDonorHouseholds: () => ({
    households: [{ id: 'h-1', name: 'Long Household' }],
    loading: false,
    error: null,
  }),
}));
vi.mock('../../donor-segment-builder/useDonorSegments', () => ({
  useDonorSegments: () => ({
    savedSegments: [
      { id: 'seg-1', name: 'Long-term Annual Leadership Circle Sustaining Donors', count: 14 },
    ],
    deleteSegment: vi.fn(),
  }),
}));
vi.mock('../../donor-segment-builder/useFiscalYearStartMonth', () => ({
  useFiscalYearStartMonth: () => 7,
}));
vi.mock('../../donor-automations/useDonorAutomations', () => ({
  useDonorAutomations: () => ({
    rules: [
      {
        id: 'rule-1',
        nonprofit_id: 'np-1',
        name: 'Automatically Draft Major Gift Stewardship Follow-Up Note for Leadership Donors',
        trigger_kind: 'large_gift',
        trigger_config: { threshold: 1000 },
        action_kind: 'draft_thank_you',
        action_config: {},
        is_active: true,
        last_evaluated_at: '2026-11-09T11:00:00Z',
        fired_keys: [],
        created_by: 'u-1',
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-11-09T00:00:00Z',
      },
    ],
    matchesByRule: { 'rule-1': [{ donorKey: 'd1' }] },
    donorCount: 3,
    loading: false,
    error: '',
    toggleRule: vi.fn(),
    removeRule: vi.fn(),
  }),
}));
vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@api')>()),
  listDonorSegments: vi.fn().mockResolvedValue({ data: [], error: null }),
  listCrmOrganizations: vi.fn().mockResolvedValue({
    data: [
      {
        id: 'org-1',
        nonprofit_id: 'np-1',
        name: LONG_NAME,
        organization_kind: 'foundation',
        ein: '94-1234567',
        website: 'https://pacific-coast-philanthropic-endowment.example.org',
        email: LONG_EMAIL,
        tags: [],
        notes_summary: 'Long institutional partner note for annual operating grantmaking.',
        metadata: {},
        deleted_at: null,
      },
    ],
    error: null,
  }),
  listCrmAffiliations: vi.fn().mockResolvedValue({
    data: [
      {
        id: 'aff-1',
        nonprofit_id: 'np-1',
        crm_contact_id: 'd1',
        crm_organization_id: 'org-1',
        role_title: 'Program Officer',
        affiliation_kind: 'program_officer',
        is_primary: true,
        status: 'active',
        deleted_at: null,
      },
    ],
    error: null,
  }),
  listCrmPledgesWithInstallments: vi.fn().mockResolvedValue({
    data: [
      {
        id: 'cp-1',
        nonprofit_id: 'np-1',
        crm_contact_id: 'd1',
        pledge_title: 'Multi-Year Community Kitchen Capital Expansion Leadership Pledge',
        total_amount: 25000,
        currency: 'USD',
        pledged_date: '2026-01-15',
        status: 'active',
        restriction_type: 'unrestricted',
        is_conditional: false,
        deleted_at: null,
        installments: [
          {
            id: 'inst-1',
            nonprofit_id: 'np-1',
            crm_pledge_id: 'cp-1',
            sequence_number: 1,
            due_date: '2026-12-01',
            scheduled_amount: 5000,
            paid_amount: 2500,
            status: 'partially_paid',
            deleted_at: null,
          },
        ],
      },
    ],
    error: null,
  }),
  listCrmMergeAudit: vi.fn().mockResolvedValue({ data: [], error: null }),
}));

const NOW = new Date('2026-11-10T12:00:00Z');
const STRESS_ROWS = [
  {
    id: 'g1',
    donor_name: LONG_NAME,
    donor_email: LONG_EMAIL,
    amount: 1500,
    received_date: '2026-11-05',
    campaign: 'Annual Community Relief',
  },
  {
    id: 'g2',
    donor_name: 'Cy',
    donor_email: 'cy@example.org',
    amount: 500,
    received_date: '2025-10-01',
  },
  {
    id: 'g3',
    donor_name: 'Cy',
    donor_email: 'cy@example.org',
    amount: 250,
    received_date: '2024-09-12',
  },
  {
    id: 'g4',
    donor_name: LONG_NAME,
    donor_email: LONG_EMAIL,
    amount: 75,
    received_date: '2025-05-01',
  },
];
const STRESS_DONORS = [
  {
    id: 'd1',
    name: LONG_NAME,
    email: LONG_EMAIL,
    giftCount: 2,
    totalGiven: 1575,
    firstGift: '2026-11-05',
    lastGift: '2026-11-05',
    donationIds: ['g1'],
    sources: ['mindlight'],
    affinity: { riskLevel: 'safe' },
  },
  {
    id: 'd2',
    name: LONG_NAME,
    email: LONG_EMAIL,
    giftCount: 1,
    totalGiven: 200,
    firstGift: '2026-10-15',
    lastGift: '2026-10-15',
    donationIds: ['g4'],
    sources: ['mindlight'],
    affinity: { riskLevel: 'safe' },
  },
  {
    id: 'd3',
    name: 'Cy',
    email: 'cy@example.org',
    giftCount: 2,
    totalGiven: 750,
    firstGift: '2024-09-12',
    lastGift: '2025-10-01',
    donationIds: ['g2', 'g3'],
    sources: ['mindlight'],
    affinity: { riskLevel: 'at_risk' },
  },
];

function Harness({ children }: { children: ReactNode }) {
  return (
    <DonorsPageProvider
      value={{
        importGiving: vi.fn(),
        openCard: vi.fn(),
        outreachState: 'waiting',
        cardKeys: new Set(DONORS_CARD_REGISTRY.modules.keys()),
      }}
    >
      <DonorCardDataProvider nonprofitId="np-1" orgName="Lantern" donations={STRESS_ROWS} now={NOW}>
        <DonorPeopleFromCardData retry={vi.fn()}>{children}</DonorPeopleFromCardData>
      </DonorCardDataProvider>
    </DonorsPageProvider>
  );
}

const ALL_MODULES: readonly CardModule[] = [...DONORS_CARD_REGISTRY.modules.values()];

beforeEach(() => {
  hooks.donorList.mockReturnValue({
    donors: STRESS_DONORS,
    loading: false,
    error: null,
    contactsTruncated: false,
  });
  hooks.approvals.mockReturnValue({
    items: [
      {
        id: 'w1',
        kindLabel: 'Thank-you draft',
        subject: LONG_SUBJECT,
        title: LONG_SUBJECT,
        audienceLabel: LONG_NAME,
        recipient: LONG_EMAIL,
        createdAt: '2026-11-09T12:00:00Z',
        origin: { kind: 'automation', label: 'Major gift rule' },
      },
    ],
    loading: false,
    error: null,
    approve: vi.fn(),
    reject: vi.fn(),
    busyId: null,
    notice: null,
  });
  hooks.activity.mockReturnValue({ items: [], loading: false, error: null });
  hooks.pledges.mockReturnValue({
    pledges: [
      {
        id: 'p1',
        donor_name: LONG_NAME,
        total_amount: 10000,
        received_amount: 2500,
        status: 'active',
        installments: [
          {
            id: 'i1',
            due_date: '2026-10-01',
            amount: 2500,
            received_amount: 0,
            status: 'scheduled',
          },
        ],
      },
    ],
    loading: false,
    error: '',
  });
});

describe('Donors expanded stencils (all 17 cards)', () => {
  it('registers all 17 cards with stencil + expanded and zero legacy Popup or Face', () => {
    expect(ALL_MODULES).toHaveLength(17);
    for (const mod of ALL_MODULES) {
      expect(mod.stencil, `${mod.card.key} missing stencil`).toBeDefined();
      expect(mod.expanded, `${mod.card.key} missing expanded`).toBeDefined();
      expect(mod.Popup, `${mod.card.key} must not have Popup`).toBeUndefined();
      expect(mod.Face, `${mod.card.key} must not have Face`).toBeUndefined();
    }
  });

  it.each(ALL_MODULES.map((m) => [m.card.key, m] as const))(
    'renders %s through ExpandedStencilSurface with zero bubble overflow under long-text stress',
    async (_key, mod) => {
      const ctx: ExpandedStencilContext = {
        card: mod.card,
        visibility: 'full',
        collapse: vi.fn(),
        open: vi.fn(),
        readOnlyActor: false,
      };
      const { container } = render(
        <Harness>
          <ExpandedStencilSurface
            stencil={mod.expanded!}
            context={ctx}
            title={mod.card.title}
            icon={mod.icon}
            page={mod.card.page}
            motion="settled"
          />
        </Harness>,
      );
      await waitFor(() => {
        expect(container.textContent?.trim().length).toBeGreaterThan(0);
      });
      assertZeroBubbleOverflow(container);
    },
  );

  it('redacts donor names in summary view and hides write controls for readOnlyActor', async () => {
    for (const key of ['today', 'directory', 'outreach', 'duplicate-queue', 'pledge-schedules']) {
      const mod = DONORS_CARD_REGISTRY.modules.get(key);
      expect(mod).toBeDefined();
      if (!mod) continue;
      const ctx: ExpandedStencilContext = {
        card: mod.card,
        visibility: 'summary',
        collapse: vi.fn(),
        open: vi.fn(),
        readOnlyActor: true,
      };
      const { container, unmount } = render(
        <Harness>
          <ExpandedStencilSurface
            stencil={mod.expanded!}
            context={ctx}
            title={mod.card.title}
            icon={mod.icon}
            page={mod.card.page}
            motion="settled"
          />
        </Harness>,
      );
      await waitFor(() => {
        expect(container.textContent?.trim().length).toBeGreaterThan(0);
      });
      expect(container.textContent).not.toContain('Maximillian');
      expect(container.querySelector('button[data-confirm]')).toBeNull();
      assertZeroBubbleOverflow(container);
      unmount();
    }
  });
});
