import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The donor handler set: the original donor intake and reads, plus Phil's
 * approved gift, household and soft credit edits (PHIL-EDIT-DONORS), which are
 * spread in from `donorEdits/` and tested there.
 */

vi.mock('../../financials', () => ({
  financialsApi: {
    recordIncome: vi.fn(async () => ({ data: { results: [{ success: true }] }, error: null })),
    listAllDonations: vi.fn(async () => ({
      data: [
        { amount: 100, donor_email: 'a@x.org', donor_name: 'A' },
        { amount: 50, donor_email: 'a@x.org', donor_name: 'A' },
      ],
      error: null,
    })),
  },
}));
const giftEdit = vi.hoisted(() =>
  vi.fn(async () => ({ success: true, data: null, message: 'edited' })),
);
vi.mock('./donorEdits/giftHouseholdHandlers', () => ({
  giftHouseholdHandlers: { update_donor_gift: giftEdit },
}));

import { financialsApi } from '../../financials';
import { donorHandlers } from './donors';

describe('donor handlers', () => {
  beforeEach(() => vi.clearAllMocks());

  it("keeps the original handlers and includes Phil's gift edits", () => {
    for (const name of ['donor-add', 'donor-list', 'donor-giving-trends', 'update_donor_gift']) {
      expect(typeof donorHandlers[name]).toBe('function');
    }
  });

  it('an approved gift with an amount saves that amount, date and method', async () => {
    const out = await donorHandlers['donor-add'](
      {
        executeImmediately: true,
        name: 'Ana',
        amount_cents: 2500,
        gift_date: '2026-11-20',
        method: 'check',
      },
      'np-1',
    );
    expect(out.success).toBe(true);
    expect(out.message).toContain('$25.00');
    const [org, sent] = vi.mocked(financialsApi.recordIncome).mock.calls[0];
    expect(org).toBe('np-1');
    const row = sent.transaction as Record<string, unknown>;
    expect(row).toMatchObject({
      donor_name: 'Ana',
      amount: 25,
      received_date: '2026-11-20',
      payment_method: 'check',
      status: 'completed',
    });
    expect(row).not.toHaveProperty('created_via');
    expect(row).not.toHaveProperty('notes');
    expect(String(row.external_id)).toMatch(/^phil-donor-add-/);
  });

  it('reports a gift the pipeline refused, instead of claiming success', async () => {
    vi.mocked(financialsApi.recordIncome).mockResolvedValueOnce({
      data: { results: [{ success: false, error: 'amount out of range' }] },
      error: null,
    } as never);
    const out = await donorHandlers['donor-add'](
      { executeImmediately: true, name: 'Ana', amount_cents: 2500 },
      'np-1',
    );
    expect(out.success).toBe(false);
    expect(out.message).toContain('amount out of range');
  });

  it('a gift without an amount is refused, never saved as 0', async () => {
    const out = await donorHandlers['donor-add']({ executeImmediately: true, name: 'Ana' }, 'np-1');
    expect(out.success).toBe(false);
    expect(out.message).toContain('How much was the gift');
    expect(financialsApi.recordIncome).not.toHaveBeenCalled();
  });

  it('writes nothing before a named approval', async () => {
    const out = await donorHandlers['donor-add']({ name: 'Ana', amount_cents: 2500 }, 'np-1');
    expect(out.success).toBe(false);
    expect(financialsApi.recordIncome).not.toHaveBeenCalled();
  });

  it('sums giving across unique donors', async () => {
    const out = await donorHandlers['donor-giving-trends']({}, 'np-1');
    expect(out.data).toEqual({ totalRaised: 150, uniqueDonors: 1, count: 2 });
    const list = await donorHandlers['donor-list']({}, 'np-1');
    expect(list.success).toBe(true);
  });

  it('loads a gift edit lazily and delegates to it', async () => {
    const out = await donorHandlers.update_donor_gift({ donation_id: 'g1' }, 'np-1');
    expect(out.message).toBe('edited');
    expect(giftEdit).toHaveBeenCalledWith({ donation_id: 'g1' }, 'np-1');
  });
});
