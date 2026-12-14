import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { DonorCardDataProvider } from '../data/DonorCardData';
import { DonorPeopleFromCardData, DonorsPageProvider } from '../data/cardHost';
import { institutionalAccountsCard, pledgeSchedulesCard } from './crmUniversal';
import {
  useInstitutionalAccountsExpanded,
  usePledgeSchedulesExpanded,
} from './crmUniversalExpanded';

const apiMocks = vi.hoisted(() => ({
  listCrmOrganizations: vi.fn(),
  listCrmAffiliations: vi.fn(),
  listCrmPledgesWithInstallments: vi.fn(),
  recordCrmInstallmentPayment: vi.fn(),
}));

vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@api')>()),
  listCrmOrganizations: apiMocks.listCrmOrganizations,
  listCrmAffiliations: apiMocks.listCrmAffiliations,
  listCrmPledgesWithInstallments: apiMocks.listCrmPledgesWithInstallments,
  recordCrmInstallmentPayment: apiMocks.recordCrmInstallmentPayment,
}));
vi.mock('../../hooks/useDonorList', () => ({
  useDonorList: () => ({ donors: [], loading: false, error: null, contactsTruncated: false }),
}));
vi.mock('../../donor-outreach-log/useOutreachApprovals', () => ({
  useOutreachApprovals: () => ({ items: [], loading: false, error: null }),
}));
vi.mock('../../donor-outreach-log/useOutreachActivity', () => ({
  useOutreachActivity: () => ({ items: [], loading: false, error: null }),
}));
vi.mock('@hooks/usePledges', () => ({
  usePledges: () => ({ pledges: [], loading: false, error: '' }),
}));

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <DonorsPageProvider
      value={{ importGiving: vi.fn(), outreachState: 'drafts', cardKeys: new Set() }}
    >
      <DonorCardDataProvider
        nonprofitId="np-1"
        donations={[]}
        now={new Date('2026-11-10T12:00:00Z')}
      >
        <DonorPeopleFromCardData retry={vi.fn()}>{children}</DonorPeopleFromCardData>
      </DonorCardDataProvider>
    </DonorsPageProvider>
  );
}

beforeEach(() => {
  apiMocks.listCrmOrganizations.mockResolvedValue({
    data: [
      {
        id: 'o1',
        name: 'Bay Foundation',
        organization_kind: 'foundation',
        ein: '94-1111111',
        website: null,
        notes_summary: 'Partner',
        deleted_at: null,
      },
    ],
    error: null,
  });
  apiMocks.listCrmAffiliations.mockResolvedValue({
    data: [{ id: 'a1', crm_organization_id: 'o1' }],
    error: null,
  });
  apiMocks.listCrmPledgesWithInstallments.mockResolvedValue({
    data: [
      {
        id: 'p1',
        pledge_title: 'Capital Pledge',
        total_amount: 10000,
        status: 'active',
        installments: [
          {
            id: 'i1',
            due_date: '2026-12-01',
            scheduled_amount: 2500,
            paid_amount: 0,
            status: 'scheduled',
          },
        ],
      },
    ],
    error: null,
  });
  apiMocks.recordCrmInstallmentPayment.mockResolvedValue({ error: null });
});

describe('crmUniversalExpanded', () => {
  it('loads institutional accounts and filters by lens', async () => {
    const ctx: ExpandedStencilContext = {
      card: institutionalAccountsCard.card,
      visibility: 'full',
      collapse: vi.fn(),
      open: vi.fn(),
      readOnlyActor: false,
    };
    const { result } = renderHook(() => useInstitutionalAccountsExpanded(ctx), {
      wrapper: Wrapper,
    });
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    expect(result.current.detail?.title).toBe('Bay Foundation');
    act(() => result.current.handlers?.onSelectChip?.({ groupId: 'lens', chipId: 'corporation' }));
    expect(result.current.items).toHaveLength(0);
  });

  it('loads pledge schedules and records next installment payment', async () => {
    const onDataMutated = vi.fn();
    const ctx: ExpandedStencilContext = {
      card: pledgeSchedulesCard.card,
      visibility: 'full',
      collapse: vi.fn(),
      open: vi.fn(),
      readOnlyActor: false,
      onDataMutated,
    };
    const { result } = renderHook(() => usePledgeSchedulesExpanded(ctx), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.graph?.kind).toBe('gantt'));
    await act(async () => {
      await result.current.handlers?.onAction?.({ actionId: 'record-next-payment' });
    });
    expect(apiMocks.recordCrmInstallmentPayment).toHaveBeenCalledTimes(1);
    expect(onDataMutated).toHaveBeenCalledWith(['pledge-schedules', 'commitments']);
  });
});
