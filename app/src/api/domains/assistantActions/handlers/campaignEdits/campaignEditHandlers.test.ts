import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The campaign edit tools Phil stages (cell PHIL-EDIT-CAMPAIGNS). These handlers
 * are what actually write after a person approves the card, so the tests pin:
 * nothing runs before approval, every read and write is scoped to the caller's
 * org, a stale stored "from" is refused before any write, archive never deletes,
 * and a write RLS filtered to zero rows is reported as not saved.
 */

type Row = Record<string, unknown>;

const db: {
  campaigns: Row[];
  campaign_needs: Row[];
  writes: Array<{ op: string; table: string; id?: string; nonprofitId?: string; row: Row }>;
  rlsBlocksWrites: boolean;
} = { campaigns: [], campaign_needs: [], writes: [], rlsBlocksWrites: false };

vi.mock('./campaignEditStore', () => ({
  readOwnRow: async (table: 'campaigns' | 'campaign_needs', id: string, nonprofitId: string) => {
    const row = db[table].find((r) => r.id === id && r.nonprofit_id === nonprofitId) ?? null;
    return { row: row ? { ...row } : null, error: null };
  },
  updateOwnRow: async (
    table: 'campaigns' | 'campaign_needs',
    id: string,
    nonprofitId: string,
    patch: Row,
  ) => {
    db.writes.push({ op: 'update', table, id, nonprofitId, row: patch });
    if (db.rlsBlocksWrites) return { row: null, error: null };
    const row = db[table].find((r) => r.id === id && r.nonprofit_id === nonprofitId);
    if (!row) return { row: null, error: null };
    Object.assign(row, patch);
    return { row: { id }, error: null };
  },
  insertNeed: async (row: Row) => {
    db.writes.push({ op: 'insert', table: 'campaign_needs', row });
    if (db.rlsBlocksWrites) return { row: null, error: null };
    db.campaign_needs.push({ ...row, id: 'n-new' });
    return { row: { id: 'n-new' }, error: null };
  },
}));

import { campaignHandlers } from '../campaigns';
import { STALE_REFUSAL } from './campaignEditPayload';

const ORG = 'np-1';
const APPROVED = { executeImmediately: true } as const;

beforeEach(() => {
  db.campaigns = [
    {
      id: 'c1',
      nonprofit_id: ORG,
      name: 'Spring Appeal',
      goal: 25000,
      start_date: '2026-03-01',
      end_date: '2026-05-31',
      description: 'Spring giving',
      target_audience: null,
      impact_statement: null,
      status: 'active',
    },
    { id: 'c-other', nonprofit_id: 'np-other', name: 'Not ours', goal: 1, status: 'active' },
  ];
  db.campaign_needs = [
    {
      id: 'n1',
      nonprofit_id: ORG,
      campaign_id: 'c1',
      item_name: 'Backpack',
      item_unit_cost: 25,
      quantity_needed: 40,
      description: null,
    },
  ];
  db.writes = [];
  db.rlsBlocksWrites = false;
});

describe('campaign edit handlers are registered', () => {
  it('exposes all four tools through the campaign handler map', () => {
    for (const name of [
      'campaign-update',
      'campaign-archive',
      'campaign-need-add',
      'campaign-need-update',
    ]) {
      expect(typeof campaignHandlers[name]).toBe('function');
    }
  });
});

describe('nothing runs before approval', () => {
  it.each([
    ['campaign-update', { campaign_id: 'c1', goal: 40000 }],
    ['campaign-archive', { campaign_id: 'c1', status: 'archived' }],
    [
      'campaign-need-add',
      { campaign_id: 'c1', item_name: 'Pens', item_unit_cost: 2, quantity_needed: 10 },
    ],
    ['campaign-need-update', { need_id: 'n1', quantity_needed: 60 }],
  ])('%s refuses without the approved flag and writes nothing', async (name, payload) => {
    const result = await campaignHandlers[name](payload, ORG);
    expect(result.success).toBe(false);
    expect(result.message).toMatch(/only after someone approves/);
    expect(db.writes).toHaveLength(0);
  });
});

describe('campaign-update', () => {
  it('writes only the changed fields, scoped to id and org', async () => {
    const result = await campaignHandlers['campaign-update'](
      {
        ...APPROVED,
        campaign_id: 'c1',
        goal: '$40,000',
        __from: { read: 'ok', values: { goal: 25000 } },
      },
      ORG,
    );
    expect(result.success).toBe(true);
    expect(db.writes).toEqual([
      { op: 'update', table: 'campaigns', id: 'c1', nonprofitId: ORG, row: { goal: 40000 } },
    ]);
  });

  it('refuses a stale "from" and writes nothing', async () => {
    db.campaigns[0].goal = 30000;
    const result = await campaignHandlers['campaign-update'](
      {
        ...APPROVED,
        campaign_id: 'c1',
        goal: 40000,
        __from: { read: 'ok', values: { goal: 25000 } },
      },
      ORG,
    );
    expect(result).toMatchObject({ success: false, message: STALE_REFUSAL });
    expect(db.writes).toHaveLength(0);
  });

  it('treats a numeric column read back as text as the same value', async () => {
    db.campaigns[0].goal = '25000.00';
    const result = await campaignHandlers['campaign-update'](
      {
        ...APPROVED,
        campaign_id: 'c1',
        goal: 40000,
        __from: { read: 'ok', values: { goal: 25000 } },
      },
      ORG,
    );
    expect(result.success).toBe(true);
  });

  it("never touches another organization's campaign", async () => {
    const result = await campaignHandlers['campaign-update'](
      { ...APPROVED, campaign_id: 'c-other', name: 'Mine now' },
      ORG,
    );
    expect(result.success).toBe(false);
    expect(result.message).toMatch(/could not be found in your workspace/);
    expect(db.writes).toHaveLength(0);
  });

  it('refuses an end date before the start date', async () => {
    const result = await campaignHandlers['campaign-update'](
      { ...APPROVED, campaign_id: 'c1', end_date: '2026-02-01' },
      ORG,
    );
    expect(result.success).toBe(false);
    expect(db.writes).toHaveLength(0);
  });

  it('refuses an empty name and a bad date', async () => {
    const empty = await campaignHandlers['campaign-update'](
      { ...APPROVED, campaign_id: 'c1', name: '   ' },
      ORG,
    );
    const badDate = await campaignHandlers['campaign-update'](
      { ...APPROVED, campaign_id: 'c1', start_date: 'next Tuesday' },
      ORG,
    );
    expect(empty.success).toBe(false);
    expect(badDate.success).toBe(false);
    expect(db.writes).toHaveLength(0);
  });

  it('reports a write RLS filtered to zero rows as not saved', async () => {
    db.rlsBlocksWrites = true;
    const result = await campaignHandlers['campaign-update'](
      { ...APPROVED, campaign_id: 'c1', goal: 40000 },
      ORG,
    );
    expect(result.success).toBe(false);
    expect(result.message).toMatch(/not saved/);
  });
});

describe('campaign-archive', () => {
  it('sets status to archived and deletes nothing', async () => {
    const result = await campaignHandlers['campaign-archive'](
      {
        ...APPROVED,
        campaign_id: 'c1',
        status: 'archived',
        __from: { read: 'ok', values: { status: 'active' } },
      },
      ORG,
    );
    expect(result.success).toBe(true);
    expect(db.writes).toEqual([
      { op: 'update', table: 'campaigns', id: 'c1', nonprofitId: ORG, row: { status: 'archived' } },
    ]);
    expect(db.campaigns).toHaveLength(2);
  });

  it('refuses when the status moved since staging', async () => {
    db.campaigns[0].status = 'completed';
    const result = await campaignHandlers['campaign-archive'](
      {
        ...APPROVED,
        campaign_id: 'c1',
        status: 'archived',
        __from: { read: 'ok', values: { status: 'active' } },
      },
      ORG,
    );
    expect(result).toMatchObject({ success: false, message: STALE_REFUSAL });
    expect(db.writes).toHaveLength(0);
  });
});

describe('campaign needs', () => {
  it('adds a need to our own campaign with the org id from the session', async () => {
    const result = await campaignHandlers['campaign-need-add'](
      {
        ...APPROVED,
        campaign_id: 'c1',
        item_name: 'Pens',
        item_unit_cost: '2.50',
        quantity_needed: 10,
        nonprofit_id: 'np-other',
      },
      ORG,
    );
    expect(result.success).toBe(true);
    expect(db.writes[0].row).toEqual({
      item_name: 'Pens',
      item_unit_cost: 2.5,
      quantity_needed: 10,
      campaign_id: 'c1',
      nonprofit_id: ORG,
    });
  });

  it("will not add a need to another organization's campaign", async () => {
    const result = await campaignHandlers['campaign-need-add'](
      {
        ...APPROVED,
        campaign_id: 'c-other',
        item_name: 'Pens',
        item_unit_cost: 2,
        quantity_needed: 10,
      },
      ORG,
    );
    expect(result.success).toBe(false);
    expect(db.writes).toHaveLength(0);
  });

  it('refuses a need without a quantity', async () => {
    const result = await campaignHandlers['campaign-need-add'](
      { ...APPROVED, campaign_id: 'c1', item_name: 'Pens', item_unit_cost: 2 },
      ORG,
    );
    expect(result.success).toBe(false);
    expect(db.writes).toHaveLength(0);
  });

  it('edits a need and refuses a stale quantity', async () => {
    const ok = await campaignHandlers['campaign-need-update'](
      {
        ...APPROVED,
        need_id: 'n1',
        quantity_needed: 60,
        __from: { read: 'ok', values: { quantity_needed: 40 } },
      },
      ORG,
    );
    expect(ok.success).toBe(true);
    expect(db.writes[0]).toMatchObject({
      table: 'campaign_needs',
      id: 'n1',
      nonprofitId: ORG,
      row: { quantity_needed: 60 },
    });

    const stale = await campaignHandlers['campaign-need-update'](
      {
        ...APPROVED,
        need_id: 'n1',
        quantity_needed: 80,
        __from: { read: 'ok', values: { quantity_needed: 40 } },
      },
      ORG,
    );
    expect(stale).toMatchObject({ success: false, message: STALE_REFUSAL });
    expect(db.writes).toHaveLength(1);
  });

  it('a failed stage-time read is not compared, so the approved edit still runs', async () => {
    const result = await campaignHandlers['campaign-need-update'](
      { ...APPROVED, need_id: 'n1', description: 'Grades 1 to 5', __from: { read: 'failed' } },
      ORG,
    );
    expect(result.success).toBe(true);
  });
});
