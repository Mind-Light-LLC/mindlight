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
  createCrmAffiliation,
  createCrmOrganization,
  createCrmPledgeWithInstallments,
  createDonationCredit,
  crmUniversalApi,
  getCrmConstituentRollup,
  listCrmAffiliations,
  listCrmConstituentRollups,
  listCrmMergeAudit,
  listCrmOrganizations,
  listCrmPledgesWithInstallments,
  listDonationCredits,
  recordCrmInstallmentPayment,
  reverseDuplicateMerge,
} from './crmUniversalApi';

interface MockResponse {
  data: unknown;
  error: { message: string } | null;
}

function makeChain(response: MockResponse) {
  const chain: Record<string, unknown> = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    in: vi.fn(() => chain),
    is: vi.fn(() => chain),
    order: vi.fn(() => chain),
    limit: vi.fn(() => chain),
    single: vi.fn(() => Promise.resolve(response)),
    then: (resolve: (val: MockResponse) => unknown) => Promise.resolve(response).then(resolve),
  };
  return chain;
}

describe('crmUniversalApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists institutional organizations scoped to nonprofit without touching people', async () => {
    const chain = makeChain({
      data: [
        {
          id: 'org-1',
          nonprofit_id: 'np-1',
          name: 'Bay Area Community Foundation',
          organization_kind: 'foundation',
          ein: '94-1234567',
        },
      ],
      error: null,
    });
    fromMock.mockReturnValue(chain);

    const res = await listCrmOrganizations('np-1');
    expect(fromMock).toHaveBeenCalledWith('crm_organizations');
    expect(fromMock).not.toHaveBeenCalledWith('people');
    expect(res.error).toBeNull();
    expect(res.data).toHaveLength(1);
    expect(res.data[0].name).toBe('Bay Area Community Foundation');
  });

  it('creates an organization without sending generated tenant_id', async () => {
    const insertSpy = vi.fn();
    const chain = makeChain({
      data: {
        id: 'org-2',
        nonprofit_id: 'np-1',
        name: 'Pacific Corp',
        organization_kind: 'corporation',
      },
      error: null,
    });
    fromMock.mockReturnValue({
      insert: (payload: Record<string, unknown>) => {
        insertSpy(payload);
        return chain;
      },
    });

    const res = await createCrmOrganization({
      nonprofitId: 'np-1',
      name: '  Pacific Corp  ',
      organizationKind: 'corporation',
      ein: '12-3456789',
    });

    expect(res.error).toBeNull();
    expect(insertSpy).toHaveBeenCalledTimes(1);
    const written = insertSpy.mock.calls[0][0] as Record<string, unknown>;
    expect(written.name).toBe('Pacific Corp');
    expect(written).not.toHaveProperty('tenant_id');
  });

  it('lists and creates affiliations on crm_affiliations', async () => {
    const listChain = makeChain({
      data: [{ id: 'aff-1', affiliation_kind: 'board_member' }],
      error: null,
    });
    fromMock.mockReturnValueOnce(listChain);
    const listRes = await listCrmAffiliations('np-1', { organizationId: 'org-1' });
    expect(fromMock).toHaveBeenCalledWith('crm_affiliations');
    expect(listRes.data).toHaveLength(1);

    const insertChain = makeChain({
      data: { id: 'aff-2', affiliation_kind: 'program_officer' },
      error: null,
    });
    fromMock.mockReturnValueOnce({ insert: vi.fn(() => insertChain) });
    const createRes = await createCrmAffiliation({
      nonprofitId: 'np-1',
      crmContactId: 'contact-1',
      crmOrganizationId: 'org-1',
      affiliationKind: 'program_officer',
    });
    expect(createRes.error).toBeNull();
    expect(createRes.data?.id).toBe('aff-2');
  });

  it('validates hard and soft credits including self-match guard and match_parent_donation_id', async () => {
    const missingRecipient = await createDonationCredit({
      nonprofitId: 'np-1',
      donationId: 'don-1',
      creditType: 'soft',
      amount: 500,
    });
    expect(missingRecipient.error?.message).toMatch(/Select a donor or institutional account/);

    const selfMatch = await createDonationCredit({
      nonprofitId: 'np-1',
      donationId: 'don-1',
      creditType: 'soft',
      creditReason: 'employer_match',
      crmOrganizationId: 'org-1',
      matchParentDonationId: 'don-1',
      amount: 500,
    });
    expect(selfMatch.error?.message).toMatch(/cannot match itself/);

    const insertSpy = vi.fn();
    const chain = makeChain({
      data: {
        id: 'cred-1',
        donation_id: 'don-2',
        credit_type: 'soft',
        credit_reason: 'employer_match',
        match_parent_donation_id: 'don-1',
        amount: 500,
      },
      error: null,
    });
    fromMock.mockReturnValue({
      insert: (payload: Record<string, unknown>) => {
        insertSpy(payload);
        return chain;
      },
    });

    const ok = await createDonationCredit({
      nonprofitId: 'np-1',
      donationId: 'don-2',
      creditType: 'soft',
      creditReason: 'employer_match',
      crmContactId: 'contact-1',
      matchParentDonationId: 'don-1',
      amount: 500,
    });
    expect(ok.error).toBeNull();
    expect((insertSpy.mock.calls[0][0] as Record<string, unknown>).match_parent_donation_id).toBe(
      'don-1',
    );
  });

  it('lists donation credits and constituent rollups from SECURITY INVOKER view', async () => {
    fromMock
      .mockReturnValueOnce(
        makeChain({ data: [{ id: 'cred-1', credit_type: 'hard' }], error: null }),
      )
      .mockReturnValueOnce(
        makeChain({ data: [{ crm_contact_id: 'c-1', soft_credit_total: 1200 }], error: null }),
      )
      .mockReturnValueOnce(
        makeChain({ data: { crm_contact_id: 'c-1', combined_influence_total: 2500 }, error: null }),
      );

    const credits = await listDonationCredits('np-1', { donationId: 'don-1' });
    expect(credits.data).toHaveLength(1);

    const rollups = await listCrmConstituentRollups('np-1');
    expect(fromMock).toHaveBeenCalledWith('crm_constituent_rollups');
    expect(rollups.data[0].soft_credit_total).toBe(1200);

    const one = await getCrmConstituentRollup('np-1', 'c-1');
    expect(one.data?.combined_influence_total).toBe(2500);
  });

  it('validates pledge installment totals and rolls up installment payments', async () => {
    const mismatch = await createCrmPledgeWithInstallments({
      nonprofitId: 'np-1',
      crmContactId: 'contact-1',
      totalAmount: 1000,
      pledgedDate: '2026-01-15',
      installments: [{ sequenceNumber: 1, dueDate: '2026-03-01', scheduledAmount: 500 }],
    });
    expect(mismatch.error?.message).toMatch(/add up to the pledge total/);

    fromMock
      .mockReturnValueOnce(makeChain({ data: [{ id: 'p-1', total_amount: 1000 }], error: null }))
      .mockReturnValueOnce(
        makeChain({
          data: [
            {
              id: 'i-1',
              crm_pledge_id: 'p-1',
              sequence_number: 1,
              scheduled_amount: 1000,
              paid_amount: 0,
            },
          ],
          error: null,
        }),
      );
    const listed = await listCrmPledgesWithInstallments('np-1');
    expect(listed.data).toHaveLength(1);
    expect(listed.data[0].installments).toHaveLength(1);

    const updateSpy = vi.fn();
    fromMock
      .mockReturnValueOnce(makeChain({ data: { id: 'i-1', scheduled_amount: 1000 }, error: null }))
      .mockReturnValueOnce({
        update: (val: Record<string, unknown>) => {
          updateSpy(val);
          return makeChain({ data: null, error: null });
        },
      })
      .mockReturnValueOnce(
        makeChain({ data: [{ scheduled_amount: 1000, paid_amount: 1000 }], error: null }),
      )
      .mockReturnValueOnce({
        update: (val: Record<string, unknown>) => {
          updateSpy(val);
          return makeChain({ data: null, error: null });
        },
      });

    const payRes = await recordCrmInstallmentPayment({
      pledgeId: 'p-1',
      installmentId: 'i-1',
      paidAmount: 1000,
      paidAt: '2026-03-01T00:00:00Z',
    });
    expect(payRes.error).toBeNull();
    expect(updateSpy.mock.calls[0][0]).toMatchObject({ status: 'paid', paid_amount: 1000 });
    expect(updateSpy.mock.calls[1][0]).toMatchObject({ status: 'fulfilled' });
  });

  it('requires explicit approval to merge and supports 1-click reversible un-merge', async () => {
    const blocked = await approveDuplicateMerge({
      nonprofitId: 'np-1',
      entityKind: 'contact',
      survivorId: 'c-1',
      mergedId: 'c-1',
      mergeReason: 'Duplicate',
      approvedByUserId: 'user-1',
      fieldResolutions: {},
      mergedSnapshot: {},
    });
    expect(blocked.error?.message).toMatch(/must be distinct/);

    const softDeleteSpy = vi.fn();
    fromMock
      .mockReturnValueOnce({
        insert: vi.fn(() =>
          makeChain({
            data: {
              id: 'audit-1',
              entity_kind: 'contact',
              survivor_contact_id: 'c-1',
              merged_contact_id: 'c-2',
            },
            error: null,
          }),
        ),
      })
      .mockReturnValueOnce({
        update: (val: Record<string, unknown>) => {
          softDeleteSpy(val);
          return makeChain({ data: null, error: null });
        },
      });

    const merged = await approveDuplicateMerge({
      nonprofitId: 'np-1',
      entityKind: 'contact',
      survivorId: 'c-1',
      mergedId: 'c-2',
      mergeReason: 'Same email and mailing address',
      approvedByUserId: 'user-1',
      fieldResolutions: { email: 'survivor' },
      mergedSnapshot: { first_name: 'Elena', last_name: 'Rostova' },
    });
    expect(merged.error).toBeNull();
    expect(merged.data?.id).toBe('audit-1');
    expect(softDeleteSpy.mock.calls[0][0]).toHaveProperty('deleted_at');

    const restoreSpy = vi.fn();
    fromMock
      .mockReturnValueOnce(
        makeChain({
          data: {
            id: 'audit-1',
            entity_kind: 'contact',
            merged_contact_id: 'c-2',
            merged_organization_id: null,
          },
          error: null,
        }),
      )
      .mockReturnValueOnce({
        update: (val: Record<string, unknown>) => {
          restoreSpy(val);
          return makeChain({ data: null, error: null });
        },
      });

    const reversed = await reverseDuplicateMerge({
      nonprofitId: 'np-1',
      auditId: 'audit-1',
      reversedByUserId: 'user-1',
    });
    expect(reversed.error).toBeNull();
    expect(restoreSpy.mock.calls[0][0]).toEqual({ deleted_at: null });

    fromMock.mockReturnValueOnce(makeChain({ data: [{ id: 'audit-1' }], error: null }));
    const audits = await listCrmMergeAudit('np-1');
    expect(audits.data).toHaveLength(1);
    expect(crmUniversalApi.reverseDuplicateMerge).toBe(reverseDuplicateMerge);
  });
});
