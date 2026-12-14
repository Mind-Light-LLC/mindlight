import { beforeEach, describe, expect, it, vi } from 'vitest';

const { fromMock } = vi.hoisted(() => ({
  fromMock: vi.fn(),
}));

vi.mock('@api/client', () => ({
  api: {
    supabase: {
      from: fromMock,
    },
  },
}));

import {
  approveDuplicateMerge,
  createCrmPledgeWithInstallments,
  listCrmMergeAudit,
  listCrmPledgesWithInstallments,
  recordCrmInstallmentPayment,
  reverseDuplicateMerge,
} from './crmUniversalPledgesMerge';

interface MockRes {
  data: unknown;
  error: { message: string } | null;
}

function chain(response: MockRes) {
  const c: Record<string, unknown> = {
    select: vi.fn(() => c),
    eq: vi.fn(() => c),
    in: vi.fn(() => c),
    is: vi.fn(() => c),
    order: vi.fn(() => c),
    limit: vi.fn(() => c),
    single: vi.fn(() => Promise.resolve(response)),
    then: (resolve: (val: MockRes) => unknown) => Promise.resolve(response).then(resolve),
  };
  return c;
}

describe('crmUniversalPledgesMerge', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns empty arrays cleanly when nonprofitId is omitted', async () => {
    expect(await listCrmPledgesWithInstallments(undefined)).toEqual({ data: [], error: null });
    expect(await listCrmMergeAudit(undefined)).toEqual({ data: [], error: null });
  });

  it('rolls back pledge soft-delete if installment schedule insert fails', async () => {
    const rollbackSpy = vi.fn();
    fromMock
      .mockReturnValueOnce({
        insert: vi.fn(() => chain({ data: { id: 'p-rollback' }, error: null })),
      })
      .mockReturnValueOnce({
        insert: vi.fn(() => chain({ data: null, error: { message: 'schedule write failed' } })),
      })
      .mockReturnValueOnce({
        update: (val: Record<string, unknown>) => {
          rollbackSpy(val);
          return chain({ data: null, error: null });
        },
      });

    const res = await createCrmPledgeWithInstallments({
      nonprofitId: 'np-1',
      crmOrganizationId: 'org-1',
      totalAmount: 2500,
      pledgedDate: '2026-06-01',
      installments: [{ sequenceNumber: 1, dueDate: '2026-07-01', scheduledAmount: 2500 }],
    });

    expect(res.data).toBeNull();
    expect(res.error?.message).toBe('schedule write failed');
    expect(rollbackSpy).toHaveBeenCalledWith(expect.objectContaining({ status: 'cancelled' }));
  });

  it('rejects negative installment payments and missing merge approval fields', async () => {
    const neg = await recordCrmInstallmentPayment({
      pledgeId: 'p-1',
      installmentId: 'i-1',
      paidAmount: -10,
      paidAt: '2026-06-01T00:00:00Z',
    });
    expect(neg.error?.message).toMatch(/cannot be negative/);

    const noApprover = await approveDuplicateMerge({
      nonprofitId: 'np-1',
      entityKind: 'organization',
      survivorId: 'org-1',
      mergedId: 'org-2',
      mergeReason: 'Duplicate org',
      approvedByUserId: '',
      fieldResolutions: {},
      mergedSnapshot: {},
    });
    expect(noApprover.error?.message).toMatch(/Explicit staff approval/);

    const missingReverse = await reverseDuplicateMerge({
      nonprofitId: 'np-1',
      auditId: '',
      reversedByUserId: 'user-1',
    });
    expect(missingReverse.error?.message).toMatch(/Missing audit record/);
  });
});
