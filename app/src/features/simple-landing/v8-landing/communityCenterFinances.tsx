import { FileText, ListChecks, PiggyBank, Scale, TrendingUp, Wallet } from 'lucide-react';
import { cardRegistry, cardSize as s } from '@features/widgets';
import type { CardModule } from '@features/widgets';
import { makeCommunityCard, useDemoApproval } from './communityCenterCardFactory';
import { COMMUNITY_ROOM_TABS, type CommunityRoomSpec } from './workspaceGridTypes';

const FINANCES_MODULES: readonly CardModule[] = [
  makeCommunityCard({
    key: 'runway',
    title: 'Cash on hand',
    page: 'finances',
    group: 'money-totals',
    icon: Wallet,
    defaultSize: s(2, 1),
    presets: [s(1, 1), s(2, 1), s(2, 2)],
    pill: '6.4 mo runway',
    pillOk: true,
    sub: '$34.1K avg monthly burn; $84.4K restricted pools held separate.',
    sentence: 'Operating reserves cover 6.4 months at current burn.',
    source: 'Plaid balances + QuickBooks Classes',
    stencil: {
      kind: 'chart',
      useModel: () => ({
        headline: { display: '$218.4K', unit: 'unrestricted' },
        status: { label: '6.4 mo runway', tone: 'ok' as const },
        line: '$34.1K monthly burn · $84.4K restricted held separate.',
        plot: {
          variant: 'area' as const,
          points: [182, 191, 188, 204, 211, 218.4],
          axis: ['Jun', 'Aug', 'Nov'],
        },
        plotLabel: 'Unrestricted operating cash from June to November reaching $218.4K.',
        zeroLine: 'No operating cash balances synced yet.',
      }),
    },
    detailCols: ['Pool', 'Balance', 'Use Rule', 'Coverage'],
    detailRows: [
      ['Unrestricted Operating', '$218,400', 'General center ops', '6.4 months'],
      ['Restricted Grant Pools', '$84,400', '3 active awards', 'Tracked by class'],
    ],
  }),
  makeCommunityCard({
    key: 'income',
    title: 'Money coming in',
    page: 'finances',
    group: 'money-totals',
    icon: TrendingUp,
    defaultSize: s(2, 2),
    presets: [s(2, 1), s(2, 2)],
    pill: '+14% vs Oct',
    pillOk: true,
    sub: 'Gifts, supper sponsorships, and monthly grant drawdowns.',
    sentence: 'Total inflows reached $48,600 in November.',
    source: 'Givebutter + Stripe + Plaid deposits',
    stencil: {
      kind: 'chart',
      useModel: () => ({
        headline: { display: '$48.6K', unit: 'this month' },
        status: { label: '+14% vs Oct', tone: 'ok' as const },
        line: 'Gifts, supper sponsorships, and monthly grant drawdowns.',
        plot: {
          variant: 'bars' as const,
          columns: [
            { label: 'Jun', values: [12, 14, 5] },
            { label: 'Jul', values: [14, 15, 7] },
            { label: 'Aug', values: [10, 16, 7] },
            { label: 'Sep', values: [15, 19, 7] },
            { label: 'Oct', values: [16, 18, 8] },
            { label: 'Nov', values: [18.5, 24.1, 6] },
          ],
          slots: 6,
          series: ['Grants', 'Donors', 'Events'],
        },
        plotLabel: 'Monthly inflows by channel from June to November, reaching $48.6K.',
        zeroLine: 'No inflows recorded yet this period.',
      }),
    },
    detailCols: ['Source', 'Month Total', 'Tied To'],
    detailRows: [
      ['Givebutter + Stripe Gifts', '$24,100', '42 donor receipts'],
      ['Alameda Nutrition Drawdown', '$18,500', 'Award MLF-014'],
    ],
  }),
  makeCommunityCard({
    key: 'waiting',
    title: 'Waiting on you',
    page: 'finances',
    group: 'accounts-and-payroll',
    icon: ListChecks,
    defaultSize: s(1, 1),
    fixed: true,
    pill: 'Needs OK',
    approvable: true,
    sub: 'East Bay Produce #4812 coded to MLF-014 §3.',
    sentence: 'One produce invoice waits for Treasurer sign-off.',
    source: 'QuickBooks Bills + Award MLF-014',
    stencil: {
      kind: 'actions',
      useModel: () => {
        const { approvedKeys } = useDemoApproval();
        const isApproved = approvedKeys.has('waiting');
        return {
          total: isApproved ? 0 : 1,
          unit: 'bill to OK',
          items: isApproved
            ? []
            : [
                {
                  id: 'produce-4812',
                  title: 'East Bay Produce',
                  detail: '$1,840 · MLF-014',
                },
              ],
          zeroLine: 'All staged bills are signed off.',
        };
      },
    },
    detailCols: ['Vendor', 'Amount', 'Suggested Code', 'Invoice'],
    detailRows: [['East Bay Produce Co.', '$1,840', 'MLF-014 Direct Food §3', '#4812']],
  }),
  makeCommunityCard({
    key: 'funds',
    title: 'Funds and restrictions',
    page: 'finances',
    group: 'accounts-and-payroll',
    icon: Scale,
    defaultSize: s(1, 2),
    presets: [s(1, 1), s(1, 2), s(2, 2)],
    pill: '100% compliant',
    pillOk: true,
    sub: 'Spend-down pace against funder clauses.',
    sentence: 'Three restricted pools tracked by QuickBooks Class.',
    source: 'QuickBooks Classes + Award Agreements',
    stencil: {
      kind: 'chart',
      useModel: () => ({
        headline: { display: '$84.4K', unit: 'remaining' },
        status: { label: '100% compliant', tone: 'ok' as const },
        line: 'Three restricted pools tracked by class.',
        plot: {
          variant: 'meters' as const,
          rows: [
            {
              id: 'alameda',
              label: 'Alameda MLF-014',
              display: '$18.4K left',
              value: 85,
              max: 100,
            },
            {
              id: 'measure-y',
              label: 'Measure Y Youth',
              display: '$41.0K left',
              value: 54,
              max: 100,
            },
            { id: 'kitchen', label: 'Kitchen Equip', display: '$25.0K left', value: 44, max: 100 },
          ],
        },
        plotLabel: 'Spend-down progress across three restricted grant pools.',
        zeroLine: 'No restricted pools active.',
      }),
    },
    detailCols: ['Fund', 'Awarded', 'Spent', 'Remaining'],
    detailRows: [
      ['Alameda MLF-014', '$125,000', '$106,600', '$18,400'],
      ['Oakland Measure Y Youth', '$90,000', '$49,000', '$41,000'],
      ['Kitchen & Cold-Storage Fund', '$45,000', '$20,000', '$25,000'],
    ],
  }),
  makeCommunityCard({
    key: 'budgets',
    title: 'Program budgets',
    page: 'finances',
    group: 'money-totals',
    icon: PiggyBank,
    defaultSize: s(2, 1),
    presets: [s(1, 1), s(2, 1), s(2, 2)],
    pill: 'Within 2%',
    pillOk: true,
    sub: 'Actual monthly spend vs board-approved FY26 budget.',
    sentence: 'Every program tracks within two percent of plan.',
    source: 'FY26 Board Budget + QuickBooks P&L',
    stencil: {
      kind: 'chart',
      useModel: () => ({
        headline: { display: '$41.2K', unit: 'monthly plan' },
        status: { label: 'Within 2%', tone: 'ok' as const },
        line: 'Actual spend vs FY26 board budget.',
        plot: {
          variant: 'meters' as const,
          rows: [
            {
              id: 'pantry',
              label: 'Oak St. Food Pantry',
              display: '$14.5K / mo',
              value: 98,
              max: 100,
            },
            {
              id: 'tutoring',
              label: 'After-School Tutoring',
              display: '$12.2K / mo',
              value: 98,
              max: 100,
            },
            {
              id: 'nav',
              label: 'Family Nav + Seniors',
              display: '$13.9K / mo',
              value: 99,
              max: 100,
            },
          ],
        },
        plotLabel: 'Monthly actual spend compared to FY26 budget across three cost centers.',
        zeroLine: 'No program budgets configured.',
      }),
    },
    detailCols: ['Cost Center', 'YTD Budget', 'YTD Actual', 'Status'],
    detailRows: [
      ['Oak St. Food Pantry', '$162,800', '$159,400', 'Under by 2.1%'],
      ['After-School Tutoring', '$136,400', '$134,900', 'On budget'],
    ],
  }),
  makeCommunityCard({
    key: 'spending',
    title: 'Spending to sort',
    page: 'finances',
    group: 'accounts-and-payroll',
    icon: FileText,
    defaultSize: s(1, 1),
    presets: [s(1, 1), s(2, 1)],
    pill: 'Ready to tag',
    pillOk: true,
    sub: 'Center debit card charges waiting for program class tags.',
    sentence: 'Four card receipts ready for class assignment.',
    source: 'Plaid Card Feed',
    stencil: {
      kind: 'actions',
      useModel: () => ({
        total: 4,
        unit: 'receipts',
        items: [
          { id: 'smart-final', title: 'Smart & Final #204', detail: '$312 · Senior Hot Lunch' },
          { id: 'lakeshore', title: 'Lakeshore Learning', detail: '$189 · Tutoring' },
        ],
        zeroLine: 'All card charges are tagged.',
      }),
    },
    detailCols: ['Merchant', 'Amount', 'Suggested Class'],
    detailRows: [
      ['Smart & Final #204', '$312', 'Senior Hot Lunch'],
      ['Lakeshore Learning', '$189', 'After-School Tutoring'],
    ],
  }),
];

const FINANCES_META = COMMUNITY_ROOM_TABS[1];

export const FINANCES_ROOM_SPEC: CommunityRoomSpec = {
  ...FINANCES_META,
  title: 'Finances',
  subtitle:
    'Operating cash, restricted grant pools, program budgets, and bills waiting on sign-off.',
  freshnessLabel: 'Plaid & QuickBooks synced',
  brief: (
    <>
      Operating cash covers <b>6.4 months</b> at $34.1K monthly burn, with{' '}
      <b>1 restricted produce bill</b> waiting on Treasurer approval.
    </>
  ),
  modules: FINANCES_MODULES,
  registry: cardRegistry('finances', FINANCES_MODULES),
  defaults: ['runway', 'income', 'waiting', 'funds', 'budgets', 'spending'],
};
