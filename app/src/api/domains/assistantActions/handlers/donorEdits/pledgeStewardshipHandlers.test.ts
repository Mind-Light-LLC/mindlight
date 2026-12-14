import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Pledge, automation, interaction and follow-up handlers (PHIL-EDIT-DONORS).
 * They run only after the person approves the card. Proves a stale "from"
 * writes nothing, every pledge write is first proven to belong to this org, the
 * org comes from the session argument, nothing sends, and the schedule math
 * always adds up.
 */

const db = vi.hoisted(() => {
  type Row = Record<string, unknown>;
  const store: Record<string, Row[]> = {};
  const updates: Array<{ table: string; values: Row; eqs: Array<[string, string]> }> = [];
  function builder(table: string) {
    const eqs: Array<[string, string]> = [];
    let values: Row | null = null;
    let single = false;
    const q = {
      select: () => q,
      limit: () => q,
      maybeSingle: () => {
        single = true;
        return q;
      },
      update: (v: Row) => {
        values = v;
        return q;
      },
      eq: (c: string, v: string) => {
        eqs.push([c, v]);
        return q;
      },
      then<T>(resolve: (r: { data: Row[] | Row | null; error: null }) => T) {
        const rows = (store[table] ?? []).filter((r) => eqs.every(([c, v]) => r[c] === v));
        if (values) {
          updates.push({ table, values, eqs: [...eqs] });
          for (const r of rows) Object.assign(r, values);
          const changed = rows.map((r) => ({ id: r.id }));
          return Promise.resolve(
            resolve({ data: single ? (changed[0] ?? null) : changed, error: null }),
          );
        }
        return Promise.resolve(resolve({ data: rows, error: null }));
      },
    };
    return q;
  }
  return { store, updates, builder };
});

vi.mock('../../../../client', () => ({
  api: {
    supabase: {
      from: (table: string) => db.builder(table),
      auth: { getUser: async () => ({ data: { user: { id: 'user-1' } } }) },
    },
  },
}));
vi.mock('../../../donorPledges', () => ({
  createDonorPledge: vi.fn(async () => ({ data: { id: 'p-new' }, error: null })),
  recordPledgePayment: vi.fn(async () => ({ error: null })),
  cancelDonorPledge: vi.fn(async () => ({ error: null })),
}));
vi.mock('../../../donorActivity', () => ({
  createDonorInteraction: vi.fn(async () => ({ data: { id: 'x-new' }, error: null })),
  createDonorFollowUp: vi.fn(async () => ({ data: { id: 't-new' }, error: null })),
}));

import { createDonorFollowUp, createDonorInteraction } from '../../../donorActivity';
import { cancelDonorPledge, createDonorPledge, recordPledgePayment } from '../../../donorPledges';
import { EDGE_MODEL_WRITE_ACTIONS } from '../../executeModelWrite';
import { STALE_REFUSAL } from './editKit';
import { PLEDGE_STEWARDSHIP_TOOL_NAMES } from './lazy';
import {
  PLEDGE_STEWARDSHIP_COLUMN_MAPS,
  addMonths,
  evenSchedule,
  pledgeStewardshipHandlers as ps,
} from './pledgeStewardshipHandlers';

const ORG = 'np-1';
const from = (values: Record<string, unknown>) => ({ __from: { read: 'ok', values } });

function seed() {
  for (const key of Object.keys(db.store)) delete db.store[key];
  db.updates.length = 0;
  db.store.donor_automation_rules = [{ id: 'r1', nonprofit_id: ORG, is_active: true }];
  db.store.pledges = [
    { id: 'p1', nonprofit_id: ORG, status: 'active' },
    { id: 'p2', nonprofit_id: 'np-other', status: 'active' },
  ];
  db.store.pledge_installments = [
    { id: 'i1', nonprofit_id: ORG, pledge_id: 'p1', received_amount: 0 },
  ];
}

describe('pledge and stewardship handlers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    seed();
  });

  it('registers six tools, none committed on the Edge without approval', () => {
    expect(Object.keys(ps).sort()).toEqual([
      'cancel_donor_pledge',
      'create_donor_follow_up',
      'create_donor_pledge',
      'log_donor_interaction',
      'record_pledge_installment',
      'set_donor_automation_active',
    ]);
    for (const name of Object.keys(ps)) expect(EDGE_MODEL_WRITE_ACTIONS.has(name)).toBe(false);
  });

  it('switches a rule only when its from still holds', async () => {
    db.store.donor_automation_rules[0].is_active = false;
    const stale = await ps.set_donor_automation_active(
      { rule_id: 'r1', is_active: false, ...from({ is_active: true }) },
      ORG,
    );
    expect(stale.message).toBe(STALE_REFUSAL);
    expect(db.updates).toHaveLength(0);

    db.store.donor_automation_rules[0].is_active = true;
    const fresh = await ps.set_donor_automation_active(
      { rule_id: 'r1', is_active: false, ...from({ is_active: true }) },
      ORG,
    );
    expect(fresh.success).toBe(true);
    expect(db.updates[0]).toMatchObject({
      table: 'donor_automation_rules',
      values: { is_active: false },
      eqs: [
        ['id', 'r1'],
        ['nonprofit_id', ORG],
      ],
    });
    const again = await ps.set_donor_automation_active({ rule_id: 'r1', is_active: false }, ORG);
    expect(again.success).toBe(false);
  });

  it('cancels a pledge only in this org and only when its from still holds', async () => {
    const elsewhere = await ps.cancel_donor_pledge({ pledge_id: 'p2', status: 'cancelled' }, ORG);
    expect(elsewhere.success).toBe(false);
    db.store.pledges[0].status = 'fulfilled';
    const stale = await ps.cancel_donor_pledge(
      { pledge_id: 'p1', status: 'cancelled', ...from({ status: 'active' }) },
      ORG,
    );
    expect(stale.message).toBe(STALE_REFUSAL);
    expect(cancelDonorPledge).not.toHaveBeenCalled();

    db.store.pledges[0].status = 'active';
    const fresh = await ps.cancel_donor_pledge(
      { pledge_id: 'p1', status: 'cancelled', ...from({ status: 'active' }) },
      ORG,
    );
    expect(fresh.success).toBe(true);
    expect(cancelDonorPledge).toHaveBeenCalledWith('p1');
    const wrongStatus = await ps.cancel_donor_pledge({ pledge_id: 'p1', status: 'active' }, ORG);
    expect(wrongStatus.success).toBe(false);
  });

  it('records an installment against its own pledge, refusing a stale one', async () => {
    db.store.pledge_installments[0].received_amount = 50;
    const stale = await ps.record_pledge_installment(
      { installment_id: 'i1', received_amount: 100, ...from({ received_amount: 0 }) },
      ORG,
    );
    expect(stale.message).toBe(STALE_REFUSAL);
    expect(recordPledgePayment).not.toHaveBeenCalled();

    db.store.pledge_installments[0].received_amount = 0;
    const fresh = await ps.record_pledge_installment(
      {
        installment_id: 'i1',
        received_amount: 100,
        received_on: '2026-11-25',
        ...from({ received_amount: 0 }),
      },
      ORG,
    );
    expect(fresh.success).toBe(true);
    expect(recordPledgePayment).toHaveBeenCalledWith({
      pledgeId: 'p1',
      installmentId: 'i1',
      amount: 100,
      receivedOn: '2026-11-25',
    });
    const negative = await ps.record_pledge_installment(
      { installment_id: 'i1', received_amount: -1 },
      ORG,
    );
    expect(negative.success).toBe(false);
  });

  it('builds an even schedule that always adds up, in the session org', async () => {
    const lines = evenSchedule(100, 3, '2026-01-31', 1);
    expect(lines.map((l) => l.amount)).toEqual([33.33, 33.33, 33.34]);
    expect(lines.map((l) => l.dueDate)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31']);
    expect(addMonths('2026-11-15', 12)).toBe('2027-11-15');
    await ps.create_donor_pledge(
      { donor_name: 'Sam', total_amount: 1200, installment_count: 12, nonprofitId: 'np-other' },
      ORG,
    );
    expect(createDonorPledge).toHaveBeenCalledWith(
      expect.objectContaining({ nonprofitId: ORG, totalAmount: 1200 }),
    );
    const badDate = await ps.create_donor_pledge(
      { donor_name: 'Sam', total_amount: 10, promised_at: 'soon' },
      ORG,
    );
    expect(badDate.success).toBe(false);
  });

  it('logs an interaction and creates a follow-up without sending anything', async () => {
    const noted = await ps.log_donor_interaction(
      { donor_key: 'maria@x.org', kind: 'call', subject: 'Gala' },
      ORG,
    );
    expect(noted.success).toBe(true);
    expect(createDonorInteraction).toHaveBeenCalledWith(
      expect.objectContaining({ nonprofit_id: ORG, kind: 'call', subject: 'Gala' }),
    );
    const badKind = await ps.log_donor_interaction(
      { donor_key: 'maria@x.org', kind: 'sms', subject: 'x' },
      ORG,
    );
    expect(badKind.success).toBe(false);

    const task = await ps.create_donor_follow_up(
      { donor_key: 'tom@x.org', title: 'Call Tom', due_date: '2026-12-01' },
      ORG,
    );
    expect(task.success).toBe(true);
    expect(createDonorFollowUp).toHaveBeenCalledWith(
      expect.objectContaining({ nonprofit_id: ORG, title: 'Call Tom', priority: 'medium' }),
    );
  });

  it('lists exactly its handlers for the lazy loader', () => {
    expect([...PLEDGE_STEWARDSHIP_TOOL_NAMES].sort()).toEqual(Object.keys(ps).sort());
  });

  it('keeps the column maps in step with the Edge declarations', () => {
    expect(PLEDGE_STEWARDSHIP_COLUMN_MAPS).toEqual({
      record_pledge_installment: { received_amount: 'received_amount' },
      cancel_donor_pledge: { status: 'status' },
      set_donor_automation_active: { is_active: 'is_active' },
    });
  });
});
