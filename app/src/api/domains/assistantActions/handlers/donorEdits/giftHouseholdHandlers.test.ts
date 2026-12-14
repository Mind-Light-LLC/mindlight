import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Gift, household, member and soft credit handlers (PHIL-EDIT-DONORS). They run
 * only after the person approves the card. Proves a stale "from" writes nothing,
 * another org's record is never touched, archive never deletes, the org comes
 * from the session argument, and the column maps match the Edge declarations
 * (pinned in the Edge donors-edit parity test).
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
        // Mirror JSON serialization: an undefined column is not sent.
        values = Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined));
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
vi.mock('../../../donorHouseholds', () => ({
  createDonorHousehold: vi.fn(async () => ({ data: { id: 'h-new' }, error: null })),
  addDonorHouseholdMember: vi.fn(async () => ({ data: { id: 'm-new' }, error: null })),
  createDonationSoftCredit: vi.fn(async () => ({ data: { id: 's-new' }, error: null })),
}));

import {
  addDonorHouseholdMember,
  createDonationSoftCredit,
  createDonorHousehold,
} from '../../../donorHouseholds';
import { STALE_REFUSAL } from './editKit';
import { GIFT_HOUSEHOLD_TOOL_NAMES } from './lazy';
import { GIFT_HOUSEHOLD_COLUMN_MAPS, giftHouseholdHandlers as gh } from './giftHouseholdHandlers';

const ORG = 'np-1';
const from = (values: Record<string, unknown>) => ({ __from: { read: 'ok', values } });

function seed() {
  for (const key of Object.keys(db.store)) delete db.store[key];
  db.updates.length = 0;
  db.store.donations = [
    { id: 'g1', nonprofit_id: ORG, fund: 'General', thanked_at: null },
    { id: 'g2', nonprofit_id: 'np-other', fund: 'Theirs', thanked_at: null },
  ];
  db.store.donor_households = [
    { id: 'h1', nonprofit_id: ORG, name: 'Rivera', primary_donor_key: null, deleted_at: null },
  ];
  db.store.donor_household_members = [
    { id: 'm1', nonprofit_id: ORG, member_role: 'member', deleted_at: null },
  ];
  db.store.donation_soft_credits = [
    { id: 's1', nonprofit_id: ORG, amount: 50, credit_reason: 'other', deleted_at: null },
  ];
}

describe('gift and household handlers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    seed();
  });

  it('registers the seven gift and household tools', () => {
    expect(Object.keys(gh).sort()).toEqual([
      'add_household_member',
      'add_soft_credit',
      'create_donor_household',
      'update_donor_gift',
      'update_donor_household',
      'update_household_member',
      'update_soft_credit',
    ]);
  });

  it('refuses a stale gift edit and writes nothing', async () => {
    db.store.donations[0].fund = 'Restricted';
    const out = await gh.update_donor_gift(
      { donation_id: 'g1', fund: 'Building', ...from({ fund: 'General', thanked: null }) },
      ORG,
    );
    expect(out).toMatchObject({ success: false, message: STALE_REFUSAL });
    expect(db.updates).toHaveLength(0);
  });

  it('marks a gift thanked, scoped to the org, stamping who did it', async () => {
    const out = await gh.update_donor_gift(
      { donation_id: 'g1', thanked: true, ...from({ fund: 'General', thanked: null }) },
      ORG,
    );
    expect(out.success).toBe(true);
    expect(db.updates).toHaveLength(1);
    expect(db.updates[0].eqs).toEqual([
      ['id', 'g1'],
      ['nonprofit_id', ORG],
    ]);
    expect(Object.keys(db.updates[0].values).sort()).toEqual(['thanked_at', 'thanked_by']);
    expect(db.updates[0].values.thanked_by).toBe('user-1');
  });

  it('moves a gift to another fund, and refuses to un-thank or a no-op', async () => {
    const moved = await gh.update_donor_gift({ donation_id: 'g1', fund: 'Building' }, ORG);
    expect(moved.success).toBe(true);
    expect(db.updates[0].values).toEqual({ fund: 'Building' });
    const unthank = await gh.update_donor_gift({ donation_id: 'g1', thanked: false }, ORG);
    expect(unthank.success).toBe(false);
    const noop = await gh.update_donor_gift({ donation_id: 'g1', fund: 'Building' }, ORG);
    expect(noop.success).toBe(false);
    expect((await gh.update_donor_gift({}, ORG)).success).toBe(false);
  });

  it("never touches another org's gift", async () => {
    const out = await gh.update_donor_gift({ donation_id: 'g2', fund: 'Mine' }, ORG);
    expect(out.success).toBe(false);
    expect(db.updates).toHaveLength(0);
    const credit = await gh.add_soft_credit({ donation_id: 'g2', donor_key: 'jo@x.org' }, ORG);
    expect(credit.success).toBe(false);
    expect(createDonationSoftCredit).not.toHaveBeenCalled();
  });

  it('creates a household in the session org, ignoring an org in the payload', async () => {
    expect((await gh.create_donor_household({}, ORG)).success).toBe(false);
    await gh.create_donor_household({ name: 'Lee', nonprofit_id: 'np-other' }, ORG);
    expect(createDonorHousehold).toHaveBeenCalledWith(
      expect.objectContaining({ nonprofit_id: ORG, name: 'Lee' }),
    );
  });

  it('archives and renames a household, never deleting it', async () => {
    const out = await gh.update_donor_household(
      { household_id: 'h1', archived: true, name: 'Rivera family' },
      ORG,
    );
    expect(out.success).toBe(true);
    expect(db.store.donor_households).toHaveLength(1);
    expect(db.updates[0].values.name).toBe('Rivera family');
    expect(typeof db.updates[0].values.deleted_at).toBe('string');
    const blank = await gh.update_donor_household({ household_id: 'h1', name: ' ' }, ORG);
    expect(blank.success).toBe(false);
    expect((await gh.update_donor_household({ household_id: 'nope' }, ORG)).success).toBe(false);
  });

  it('adds a member only to a household in this org, with a known role', async () => {
    const badRole = await gh.add_household_member(
      { household_id: 'h1', donor_key: 'a@b.org', member_role: 'boss' },
      ORG,
    );
    expect(badRole.success).toBe(false);
    const elsewhere = await gh.add_household_member(
      { household_id: 'h9', donor_key: 'a@b.org' },
      ORG,
    );
    expect(elsewhere.success).toBe(false);
    const ok = await gh.add_household_member({ household_id: 'h1', donor_key: 'a@b.org' }, ORG);
    expect(ok.success).toBe(true);
    expect(addDonorHouseholdMember).toHaveBeenCalledWith(
      expect.objectContaining({ nonprofit_id: ORG, household_id: 'h1', member_role: 'member' }),
    );
  });

  it('changes a member role and refuses a stale one', async () => {
    const stale = await gh.update_household_member(
      {
        member_id: 'm1',
        member_role: 'spouse',
        ...from({ member_role: 'primary', archived: null }),
      },
      ORG,
    );
    expect(stale.message).toBe(STALE_REFUSAL);
    const ok = await gh.update_household_member({ member_id: 'm1', member_role: 'spouse' }, ORG);
    expect(ok.success).toBe(true);
    expect(db.updates.at(-1)?.values).toEqual({ member_role: 'spouse' });
  });

  it('edits and archives a soft credit without touching the gift', async () => {
    const negative = await gh.update_soft_credit({ soft_credit_id: 's1', amount: -5 }, ORG);
    expect(negative.success).toBe(false);
    const ok = await gh.update_soft_credit(
      { soft_credit_id: 's1', amount: 75, credit_reason: 'matching_gift', archived: true },
      ORG,
    );
    expect(ok.success).toBe(true);
    expect(db.updates.every((u) => u.table === 'donation_soft_credits')).toBe(true);
    const added = await gh.add_soft_credit(
      { donation_id: 'g1', donor_key: 'jo@x.org', credit_reason: 'solicited', amount: 20 },
      ORG,
    );
    expect(added.success).toBe(true);
    expect(createDonationSoftCredit).toHaveBeenCalledWith(
      expect.objectContaining({ nonprofit_id: ORG, donation_id: 'g1', amount: 20 }),
    );
  });

  it('lists exactly its handlers for the lazy loader', () => {
    expect([...GIFT_HOUSEHOLD_TOOL_NAMES].sort()).toEqual(Object.keys(gh).sort());
  });

  it('keeps the column maps in step with the Edge declarations', () => {
    expect(GIFT_HOUSEHOLD_COLUMN_MAPS).toEqual({
      update_donor_gift: { fund: 'fund', thanked: 'thanked_at' },
      update_donor_household: {
        name: 'name',
        primary_donor_key: 'primary_donor_key',
        archived: 'deleted_at',
      },
      update_household_member: { member_role: 'member_role', archived: 'deleted_at' },
      update_soft_credit: {
        amount: 'amount',
        credit_reason: 'credit_reason',
        archived: 'deleted_at',
      },
    });
  });
});
