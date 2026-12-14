import { describe, expect, it } from 'vitest';
import { categoricalColor } from '../../../components/overview/programColors';
import { buildMoneyFlow } from '../../../utils/moneyFlowModel';
import type { MoneyFlowInput, RestrictionKey } from '../../../utils/moneyFlowModel';
import { buildMoneyFlowFace, flowRecords } from './moneyFlowFace';

const ready = { state: 'ready' as const, retry: async () => undefined };
const into = (key: string, label: string, restriction: RestrictionKey, amountUsd: number) => {
  return { channelKey: key, channelLabel: label, restriction, amountUsd };
};
const flow = (over: Partial<MoneyFlowInput> = {}) =>
  buildMoneyFlow({
    inflows: [
      into('online', 'Online giving', 'unrestricted', 6000),
      into('grants', 'Grants', 'restricted', 4000),
      into('mail', 'Checks and cash', 'unrestricted', 200),
    ],
    outflows: [
      { restriction: 'unrestricted', fn: 'program', amountUsd: 5000 },
      { restriction: 'unrestricted', fn: 'unclassified', amountUsd: 1200 },
    ],
    balancesKnown: true,
    ...over,
  });

describe('buildMoneyFlowFace', () => {
  it("converts the Overview's flow into V8Flow thousands with channel hues and summary", () => {
    const face = buildMoneyFlowFace(ready, flow());
    expect(face.state).toBe('ready');
    expect(face.flow.src).toEqual([
      ['Online giving', 6],
      ['Grants', 4],
      ['Checks and cash', 0.2],
    ]);
    expect(face.flow.mid).toEqual([
      ['Unrestricted', 6.2],
      ['Donor restricted', 4],
    ]);
    expect(face.flow.dst).toEqual([
      ['Programs', 5],
      ['Not yet coded', 1.2],
      ['Held, not yet spent', 4],
    ]);
    expect(face.flow.colors?.['Online giving']).toBe(categoricalColor('online'));
    expect(face.flow.colors?.['Held, not yet spent']).toBe('var(--wg-s0)');
    expect(face.summary).toContain('What it may do: Unrestricted $6K, Donor restricted $4K.');
  });

  it('wires source-to-fund and fund-to-use edge indices and colors', () => {
    const { flow: v8 } = buildMoneyFlowFace(ready, flow());
    expect(v8.a).toHaveLength(3);
    expect(v8.b).toHaveLength(3);
    expect(v8.colors?.['Unrestricted']).toBe('var(--wg-accent-ink)');
    expect(v8.colors?.['Programs']).toBe('var(--wg-accent)');
  });

  it('says in one concise line what came in and went out without apology footnotes', () => {
    expect(buildMoneyFlowFace(ready, flow()).line).toBe(
      'On record, $10K came in through 3 channels and $6K went out. $1K of spending is not coded yet.',
    );
    const drawn = [
      { restriction: 'unrestricted' as const, fn: 'program' as const, amountUsd: 9000 },
    ];
    const reserves = buildMoneyFlowFace(ready, flow({ outflows: drawn })).line;
    expect(reserves).toMatch(/\$3K came from money banked earlier\.$/);
    expect(buildMoneyFlowFace(ready, flow({ outflows: [] })).line).toBe(
      'On record, $10K came in through 3 channels and no spending is recorded. $10K is held, not yet spent.',
    );
  });

  it('names the period cleanly with zero left-out apology text', () => {
    const quarter = { words: 'this quarter', undated: 2 };
    expect(buildMoneyFlowFace(ready, flow(), quarter).line).toBe(
      'This quarter, $10K came in through 3 channels and $6K went out. $1K of spending is not coded yet.',
    );
    const none = flow({ inflows: [], outflows: [] });
    const quiet = buildMoneyFlowFace(ready, none, { words: 'this month', undated: 1 });
    expect([quiet.state, quiet.line]).toEqual([
      'empty',
      'No money in or out is recorded this month yet.',
    ]);
  });

  it('keeps the gifts and charges dated inside the period, by arrival and transaction date', () => {
    const asOf = new Date(2026, 10, 16);
    const records = {
      donations: [
        { amount: 1, created_at: '2026-11-02T10:00:00Z' },
        { amount: 2, created_at: '2026-11-02', received_date: '2026-09-30' },
        { amount: 3 },
      ],
      transactions: [
        { amount: 4, transaction_date: '2026-10-05' },
        { amount: 5, transaction_date: '2025-12-31' },
      ],
    } as unknown as Parameters<typeof flowRecords>[0];
    const quarter = flowRecords({ ...records, period: 'quarter' }, asOf);
    expect(quarter.donations.map((g) => g.amount)).toEqual([1]);
    expect(quarter.transactions.map((t) => t.amount)).toEqual([4]);
    expect(quarter.scope).toEqual({ words: 'this quarter', undated: 1 });
    const all = flowRecords(records, asOf);
    expect([all.donations.length, all.transactions.length, all.scope.words]).toEqual([3, 2, null]);
  });

  it('tells loading, a failed read and nothing recorded apart, and draws nothing for them', () => {
    const loading = buildMoneyFlowFace({ ...ready, state: 'loading' }, flow());
    expect(loading).toMatchObject({ state: 'loading', inUsd: 0, outUsd: 0 });
    expect(buildMoneyFlowFace({ ...ready, state: 'error' }, flow()).state).toBe('error');
    expect(buildMoneyFlowFace(ready, flow({ readFailed: true })).state).toBe('error');
    const none = { inflows: [], outflows: [] };
    const lines = [flow({ ...none, balancesKnown: false }), flow(none)].map((model) =>
      buildMoneyFlowFace(ready, model),
    );
    expect(lines.map((face) => [face.state, face.line])).toEqual([
      ['empty', 'Connect your bank or books, or record a gift, and the flow is drawn here.'],
      ['empty', 'Record a gift or code an expense and the flow is drawn here.'],
    ]);
  });

  it('renders a real Sankey flow from restricted funds and reported functional expenses when transactions are empty', () => {
    const emptyLive = flow({ inflows: [], outflows: [], balancesKnown: false });
    const face = buildMoneyFlowFace(
      ready,
      emptyLive,
      { words: 'this year', undated: 0 },
      {
        period: 'year',
        funds: [{ type: 'temporarily', balance: 1828906 }],
        reportedSnapshots: [
          {
            totalRevenue: 3139357,
            totalExpenses: 3139357,
            programExpenses: 2357657,
            managementExpenses: 649847,
            fundraisingExpenses: 131853,
          },
        ],
      },
    );
    expect(face.state).toBe('ready');
    expect(face.flow.src.map(([label]) => label)).toEqual(['Grants', 'Other budgeted']);
    expect(face.flow.mid.map(([label]) => label)).toEqual(['Unrestricted', 'Donor restricted']);
    expect(face.flow.dst.map(([label]) => label)).toEqual([
      'Programs',
      'Management',
      'Fundraising',
    ]);
    expect(face.flow.a.length + face.flow.b.length).toBeGreaterThanOrEqual(4);
    expect(face.line).toContain('Programs (75.1%), Management, and Fundraising.');
  });
});
