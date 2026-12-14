import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { DonorCardDataProvider } from '../data/DonorCardData';
import { DonorPeopleFromCardData, DonorsPageProvider } from '../data/cardHost';
import { duplicateQueueCard } from './crmUniversal';
import { toDuplicateInputs, useDuplicateQueueExpanded } from './crmDuplicateExpanded';

const apiMocks = vi.hoisted(() => ({
  listCrmMergeAudit: vi.fn(),
  approveDuplicateMerge: vi.fn(),
  reverseDuplicateMerge: vi.fn(),
  donorList: vi.fn(),
}));

vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@api')>()),
  listCrmMergeAudit: apiMocks.listCrmMergeAudit,
  approveDuplicateMerge: apiMocks.approveDuplicateMerge,
  reverseDuplicateMerge: apiMocks.reverseDuplicateMerge,
}));
vi.mock('@contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u-1' } }) }));
vi.mock('../../hooks/useDonorList', () => ({ useDonorList: apiMocks.donorList }));
vi.mock('../../donor-outreach-log/useOutreachApprovals', () => ({
  useOutreachApprovals: () => ({ items: [], loading: false, error: null }),
}));
vi.mock('../../donor-outreach-log/useOutreachActivity', () => ({
  useOutreachActivity: () => ({ items: [], loading: false, error: null }),
}));
vi.mock('@hooks/usePledges', () => ({
  usePledges: () => ({ pledges: [], loading: false, error: '' }),
}));

const DONORS = [
  {
    id: 'c1',
    name: 'Ada',
    email: 'ada@example.org',
    giftCount: 2,
    totalGiven: 300,
    donationIds: [],
  },
  {
    id: 'c2',
    name: 'Ada',
    email: 'ada@example.org',
    giftCount: 1,
    totalGiven: 100,
    donationIds: [],
  },
];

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
  apiMocks.donorList.mockReturnValue({
    donors: DONORS,
    loading: false,
    error: null,
    contactsTruncated: false,
  });
  apiMocks.listCrmMergeAudit.mockResolvedValue({
    data: [{ id: 'a1', merged_contact_id: 'c9', merged_organization_id: null, deleted_at: null }],
    error: null,
  });
  apiMocks.approveDuplicateMerge.mockResolvedValue({ data: { id: 'a2' }, error: null });
  apiMocks.reverseDuplicateMerge.mockResolvedValue({ error: null });
});

describe('crmDuplicateExpanded', () => {
  it('maps donor records into duplicate inputs and approves or reverses merges', async () => {
    expect(toDuplicateInputs(DONORS)).toHaveLength(2);
    const onDataMutated = vi.fn();
    const ctx: ExpandedStencilContext = {
      card: duplicateQueueCard.card,
      visibility: 'full',
      collapse: vi.fn(),
      open: vi.fn(),
      readOnlyActor: false,
      onDataMutated,
    };
    const { result } = renderHook(() => useDuplicateQueueExpanded(ctx), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.rows).toHaveLength(1));
    await act(async () => {
      await result.current.handlers?.onAction?.({
        actionId: 'approve-merge',
        itemId: result.current.rows[0].id,
      });
    });
    expect(apiMocks.approveDuplicateMerge).toHaveBeenCalledTimes(1);
    await act(async () => {
      await result.current.handlers?.onAction?.({ actionId: 'undo-last-merge' });
    });
    expect(apiMocks.reverseDuplicateMerge).toHaveBeenCalledTimes(1);
    expect(onDataMutated).toHaveBeenCalledWith(['duplicate-queue', 'directory']);
  });

  it('hides rows and undo actions in summary/read-only view', async () => {
    const ctx: ExpandedStencilContext = {
      card: duplicateQueueCard.card,
      visibility: 'summary',
      collapse: vi.fn(),
      open: vi.fn(),
      readOnlyActor: true,
    };
    const { result } = renderHook(() => useDuplicateQueueExpanded(ctx), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.rows).toEqual([]);
    expect(result.current.headerActions).toEqual([]);
  });
});
