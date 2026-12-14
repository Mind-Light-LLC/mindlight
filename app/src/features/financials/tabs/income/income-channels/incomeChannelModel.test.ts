import { describe, it, expect } from 'vitest';
import {
  buildIncomeChannels,
  classifyDonationChannel,
  totalPending,
  totalRecorded,
  type IncomeChannel,
  type IncomeChannelId,
} from './incomeChannelModel';

const pick = (channels: IncomeChannel[], id: IncomeChannelId): IncomeChannel => {
  const found = channels.find((channel) => channel.id === id);
  if (!found) throw new Error(`channel ${id} missing from the board`);
  return found;
};

describe('classifyDonationChannel', () => {
  it('files a securities gift by its non-cash category, not its source', () => {
    // The case that motivates ordering: stock that arrived through a CRM sync.
    expect(
      classifyDonationChannel({
        is_noncash: true,
        noncash_category: 'securities',
        source: 'salesforce',
      }),
    ).toBe('securities');
  });

  it('files every other non-cash category as in-kind', () => {
    expect(classifyDonationChannel({ is_noncash: true, noncash_category: 'food' })).toBe('in_kind');
    expect(classifyDonationChannel({ is_noncash: true, noncash_category: 'services' })).toBe(
      'in_kind',
    );
  });

  it('reads in-kind off the tender, which is how the CRMs record it', () => {
    // A Neon export books an in-kind gift as Tender Type "In-Kind" with no
    // non-cash flag at all; filing it under its CRM would lose the disclosure.
    expect(classifyDonationChannel({ source: 'neoncrm', payment_method: 'In-Kind' })).toBe(
      'in_kind',
    );
    expect(classifyDonationChannel({ payment_method: 'GIK' })).toBe('in_kind');
  });

  it('does not mistake Kindful the donor platform for an in-kind gift', () => {
    expect(classifyDonationChannel({ source: 'kindful' })).toBe('platform');
  });

  it('recognises the donor platforms whose keys are not bare words', () => {
    expect(classifyDonationChannel({ integration_source: 'neoncrm' })).toBe('platform');
    expect(classifyDonationChannel({ source: 'little_green_light' })).toBe('platform');
    expect(classifyDonationChannel({ source: 'wild apricot' })).toBe('platform');
  });

  it('recognises a DAF by sponsor or by the bare token', () => {
    expect(classifyDonationChannel({ source: 'daf' })).toBe('daf');
    expect(classifyDonationChannel({ payment_method: 'Fidelity Charitable' })).toBe('daf');
    expect(classifyDonationChannel({ source: 'donor-advised fund' })).toBe('daf');
  });

  it('does not read "daf" out of the middle of another word', () => {
    expect(classifyDonationChannel({ source: 'dafish_ledger' })).toBe('other');
  });

  it('separates the live prod sources into online versus hand-entered', () => {
    // Measured on prod 2026-08-25: donations.source is one of
    // manual, mindlight, platform, stripe.
    expect(classifyDonationChannel({ source: 'stripe' })).toBe('online');
    expect(classifyDonationChannel({ source: 'mindlight' })).toBe('online');
    expect(classifyDonationChannel({ source: 'platform' })).toBe('online');
    expect(classifyDonationChannel({ source: 'manual' })).toBe('other');
  });

  it('keeps a CRM-synced check with its platform and a bare one in the mail channel', () => {
    // Tender is not a system of record. A CRM export full of payment_method
    // "CK" rows must not empty the platform channel into "checks and cash".
    expect(classifyDonationChannel({ source: 'salesforce', payment_method: 'CK' })).toBe(
      'platform',
    );
    expect(classifyDonationChannel({ source: 'mail', payment_method: 'check' })).toBe('mail');
    expect(classifyDonationChannel({ check_number: '1041' })).toBe('mail');
  });

  it('falls back to the rail identifiers when the source column is blank', () => {
    expect(classifyDonationChannel({ stripe_payment_intent_id: 'pi_1' })).toBe('online');
    expect(classifyDonationChannel({ lgl_gift_id: '42' })).toBe('platform');
  });
});

describe('buildIncomeChannels', () => {
  it('returns every channel even with no data at all', () => {
    const channels = buildIncomeChannels({});
    expect(channels).toHaveLength(10);
    expect(channels.every((channel) => channel.amount === null)).toBe(true);
    expect(channels.every((channel) => channel.state === 'available')).toBe(true);
  });

  it('reports an empty channel as null rather than zero', () => {
    // The whole point: $0 is a measured fact and this is not one.
    const channels = buildIncomeChannels({ donations: [{ amount: 500, source: 'stripe' }] });
    expect(pick(channels, 'online').amount).toBe(500);
    expect(pick(channels, 'in_kind').amount).toBeNull();
  });

  it('distinguishes a live-but-empty rail from one that is not set up', () => {
    const channels = buildIncomeChannels({ onlineConnected: true });
    expect(pick(channels, 'online').state).toBe('connected');
    expect(pick(channels, 'platform').state).toBe('available');
  });

  it('excludes agency transactions from revenue', () => {
    const channels = buildIncomeChannels({
      donations: [
        { amount: 1000, source: 'stripe' },
        { amount: 250_000, source: 'stripe', is_agency_transaction: true },
      ],
    });
    expect(pick(channels, 'online').amount).toBe(1000);
  });

  it('counts a donation with no status as completed and pending separately', () => {
    const channels = buildIncomeChannels({
      donations: [
        { amount: 100, source: 'stripe' },
        { amount: 40, source: 'stripe', status: 'pending' },
        { amount: 999, source: 'stripe', status: 'refunded' },
      ],
    });
    const online = pick(channels, 'online');
    expect(online.amount).toBe(100);
    expect(online.count).toBe(1);
    expect(online.pendingAmount).toBe(40);
  });

  it('counts an awarded grant as money and a submitted one as pending', () => {
    const channels = buildIncomeChannels({
      grants: [
        { status: 'awarded', amount_awarded: 50_000 },
        { status: 'submitted', amount_requested: 75_000 },
      ],
    });
    const grants = pick(channels, 'grants');
    expect(grants.amount).toBe(50_000);
    expect(grants.pendingAmount).toBe(75_000);
  });

  it('never counts a pledge as received money', () => {
    // received_amount is already booked as a gift elsewhere; counting it here
    // would double it.
    const channels = buildIncomeChannels({
      pledges: [{ total_amount: 30_000, received_amount: 10_000, balance_amount: 20_000 }],
    });
    const pledged = pick(channels, 'pledged');
    expect(pledged.amount).toBeNull();
    expect(pledged.pendingAmount).toBe(20_000);
    expect(pledged.isPromised).toBe(true);
    expect(pledged.state).toBe('recorded');
  });

  it('drops a cancelled or fully paid pledge', () => {
    const channels = buildIncomeChannels({
      pledges: [
        { total_amount: 5000, received_amount: 5000, balance_amount: 0 },
        { total_amount: 9000, balance_amount: 9000, status: 'cancelled' },
      ],
    });
    expect(pick(channels, 'pledged').pendingAmount).toBeNull();
  });

  it('adds contributed inventory to the in-kind channel', () => {
    const channels = buildIncomeChannels({
      donations: [{ amount: 1000, is_noncash: true, noncash_category: 'food' }],
      contributedInventory: [{ total_value: 7500 }],
    });
    expect(pick(channels, 'in_kind').amount).toBe(8500);
  });

  it('shows inventory on hand even when no in-kind gift is recorded', () => {
    const channels = buildIncomeChannels({ contributedInventory: [{ total_value: 2000 }] });
    const inKind = pick(channels, 'in_kind');
    expect(inKind.amount).toBe(2000);
    expect(inKind.state).toBe('recorded');
  });

  it('reads event revenue off the column the table actually has', () => {
    // `public.event_revenue.revenue`, introspected live. There is no `amount`
    // and no `net_amount`; reading those summed undefined and reported the
    // channel empty for an org that runs galas.
    const channels = buildIncomeChannels({ eventRevenue: [{ revenue: 8200 }, { revenue: 4300 }] });
    const events = pick(channels, 'events');
    expect(events.amount).toBe(12_500);
    expect(events.count).toBe(2);
  });
});

describe('totals', () => {
  it('reports null rather than zero when nothing at all is recorded', () => {
    const channels = buildIncomeChannels({});
    expect(totalRecorded(channels)).toBeNull();
    expect(totalPending(channels)).toBeNull();
  });

  it('sums received money across channels without the promised balance', () => {
    const channels = buildIncomeChannels({
      donations: [
        { amount: 1000, source: 'stripe' },
        { amount: 400, source: 'daf' },
      ],
      pledges: [{ total_amount: 20_000, balance_amount: 20_000 }],
    });
    expect(totalRecorded(channels)).toBe(1400);
    expect(totalPending(channels)).toBe(20_000);
  });
});

describe('grant totals from the composition rollup', () => {
  it('prefers the pre-aggregated totals over raw rows', () => {
    const channels = buildIncomeChannels({
      grantTotals: { awarded: 40_000, pending: 10_000, count: 3 },
      grants: [{ status: 'awarded', amount_awarded: 999_999 }],
    });
    expect(pick(channels, 'grants').amount).toBe(40_000);
  });

  it('does not paint $0 awarded for an org whose grants are all in review', () => {
    const channels = buildIncomeChannels({
      grantTotals: { awarded: 0, pending: 75_000, count: 3 },
    });
    const grants = pick(channels, 'grants');
    expect(grants.amount).toBeNull();
    expect(grants.pendingAmount).toBe(75_000);
  });
});
