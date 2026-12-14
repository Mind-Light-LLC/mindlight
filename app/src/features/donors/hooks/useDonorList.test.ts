import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useDonorList } from './useDonorList';

const listCrmContacts = vi.hoisted(() => vi.fn());

vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@api')>()),
  listCrmContacts,
}));

describe('useDonorList', () => {
  beforeEach(() => {
    listCrmContacts.mockReset();
    listCrmContacts.mockResolvedValue({ data: [], error: null, truncated: false });
  });

  it('aggregates donations and preserves hard/soft credit metadata on donor rows', async () => {
    const donations = [
      {
        id: 'don-1',
        donor_name: 'Maya Lin',
        donor_email: 'maya@example.org',
        amount: 500,
        received_date: '2026-06-01T00:00:00Z',
        credit_type: 'soft',
        credit_reason: 'daf_advisor',
        match_parent_donation_id: 'don-parent-1',
      },
    ];

    const { result } = renderHook(() => useDonorList('np-1', donations));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.donors).toHaveLength(1);
    expect(result.current.donors[0]).toMatchObject({
      name: 'Maya Lin',
      totalGiven: 500,
      creditType: 'soft',
      creditReason: 'daf_advisor',
      matchParentDonationId: 'don-parent-1',
    });
  });
});
