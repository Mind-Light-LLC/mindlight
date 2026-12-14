export const fmt = (n?: number | null): string => `$${(n || 0).toLocaleString()}`;

// Functional-expense totals derived from transactions tagged with function_type
// (program | management | fundraising) during sync. `tagged` is the dollar amount of
// expenses that carry a real tag; the rest is untagged. When tagged coverage is high
// enough we use this real split; below the threshold we fall back to the 75/15/10
// heuristic, clearly labeled as an estimate.
interface Form990FunctionalBreakdown {
  program?: number;
  management?: number;
  fundraising?: number;
  /** Total expense dollars that carry a real function_type tag. */
  tagged?: number;
}

interface Form990Expenses {
  ytd?: number;
  thisMonth?: number;
  byFunction?: Form990FunctionalBreakdown;
}

// Minimum share of expense dollars that must be functionally tagged before we trust
// the derived split over the 75/15/10 estimate. Below this, the heuristic stands in
// (and stays labeled as an estimate); at or above it, the real split is used.
export const FUNCTIONAL_COVERAGE_THRESHOLD = 0.8;

// Default IRS Part IX functional split used only as a labeled estimate when tagged
// coverage is below FUNCTIONAL_COVERAGE_THRESHOLD.
const ESTIMATED_SPLIT = { program: 0.75, management: 0.15, fundraising: 0.1 } as const;

interface Form990RevenueBucket {
  awarded?: number;
  ytd?: number;
}

interface Form990Revenue {
  grants?: Form990RevenueBucket;
  events?: Form990RevenueBucket;
  earned?: Form990RevenueBucket;
}

interface Form990CashData {
  bankBalance?: number;
  cashSource?: 'accounts' | 'fund_register';
}

interface Build990DataParams {
  nonprofit?: { name?: string; ein?: string; fiscal_year_end?: string };
  donations?: Array<{ status?: string; amount?: number | null }>;
  expenses?: Form990Expenses;
  revenue?: Form990Revenue;
  cashData?: Form990CashData;
}

export const build990Data = ({
  nonprofit,
  donations = [],
  expenses = {},
  revenue = {},
  cashData = {},
}: Build990DataParams) => {
  const donationTotal = (donations || [])
    .filter((d) => d.status === 'completed')
    .reduce((sum, d) => sum + Number(d.amount || 0), 0);
  const grantIncome = revenue?.grants?.awarded || 0;
  const eventRevenue = revenue?.events?.ytd || 0;
  const programRevenue = revenue?.earned?.ytd || 0;
  const totalRevenue = donationTotal + grantIncome + eventRevenue + programRevenue;
  const totalExpenses = expenses?.ytd || expenses?.thisMonth || 0;
  const cashOnHand = cashData?.bankBalance || 0;
  const netAssets = cashOnHand + (totalRevenue - totalExpenses);

  // Functional expense split: use the REAL derived split once tagged coverage clears
  // the threshold; otherwise fall back to the 75/15/10 heuristic, kept labeled as an
  // estimate. Coverage is the share of total expense dollars that carry a function_type.
  const functional = expenses?.byFunction;
  const taggedExpenses = functional?.tagged || 0;
  const taggedCoverage = totalExpenses > 0 ? taggedExpenses / totalExpenses : 0;
  const useDerivedSplit = taggedCoverage >= FUNCTIONAL_COVERAGE_THRESHOLD && taggedExpenses > 0;

  const programExpenses = useDerivedSplit
    ? functional?.program || 0
    : totalExpenses * ESTIMATED_SPLIT.program;
  const managementExpenses = useDerivedSplit
    ? functional?.management || 0
    : totalExpenses * ESTIMATED_SPLIT.management;
  const fundraisingExpenses = useDerivedSplit
    ? functional?.fundraising || 0
    : totalExpenses * ESTIMATED_SPLIT.fundraising;

  const functionalExpenseProvenance = useDerivedSplit
    ? 'derived_tagged_transactions'
    : 'estimated_75_15_10';

  const estimates = [
    ...(useDerivedSplit
      ? []
      : [
          `Functional expense allocations use a default 75/15/10 split (estimate) because only ${Math.round(
            taggedCoverage * 100,
          )}% of expenses are tagged to program, management, or fundraising. The estimate is replaced by the real split once tagging coverage reaches ${Math.round(
            FUNCTIONAL_COVERAGE_THRESHOLD * 100,
          )}%.`,
        ]),
    `Balance-sheet values are management estimates derived from ${
      cashData?.cashSource === 'fund_register' ? 'recorded fund balances' : 'connected cash'
    } plus summarized revenue and expense totals. Review against your general ledger before filing.`,
  ];

  return {
    orgName: nonprofit?.name || 'Not Connected',
    ein: nonprofit?.ein || '--',
    fiscalYearEnd: nonprofit?.fiscal_year_end || 'Dec 31',
    totalRevenue,
    totalExpenses,
    netAssets,
    programExpenses,
    managementExpenses,
    fundraisingExpenses,
    functionalExpensesEstimated: !useDerivedSplit,
    functionalCoverage: taggedCoverage,
    totalCompensation: 0,
    officerCompensation: 0,
    cashOnHand,
    investments: 0,
    totalAssets: cashOnHand,
    totalLiabilities: 0,
    contributions: donationTotal,
    grantIncome,
    programRevenue,
    eventRevenue,
    eligibleForEZ: donationTotal + grantIncome + eventRevenue + programRevenue < 200000,
    grossReceipts: totalRevenue,
    filingReadiness: 'working_paper',
    estimatedLines: estimates,
    provenance: {
      contributions: 'live_donations_table',
      grantIncome: 'derived_revenue_summary',
      eventRevenue: 'derived_revenue_summary',
      programRevenue: 'derived_revenue_summary',
      cashOnHand:
        cashOnHand > 0
          ? cashData?.cashSource === 'fund_register'
            ? 'recorded_fund_register'
            : 'connected_bank_balance'
          : 'unavailable',
      functionalExpenseSplit: functionalExpenseProvenance,
      netAssets: 'derived_from_cash_and_summary_totals',
    },
  };
};

export const buildForm990Sections = (data: ReturnType<typeof build990Data>) => [
  {
    part: 'Part I',
    title: 'Summary',
    status: data.totalRevenue > 0 ? 'complete' : 'review',
    fields: [
      { line: '8', label: 'Total Contributions', value: data.contributions, type: 'currency' },
      { line: '9', label: 'Program Service Revenue', value: data.programRevenue, type: 'currency' },
      { line: '12', label: 'Total Revenue', value: data.totalRevenue, type: 'currency' },
      { line: '18', label: 'Total Expenses', value: data.totalExpenses, type: 'currency' },
      {
        line: '19',
        label: 'Revenue Less Expenses',
        value: data.totalRevenue - data.totalExpenses,
        type: 'currency',
      },
      { line: '22', label: 'Total Assets (EOY)', value: data.totalAssets, type: 'currency' },
    ],
  },
  {
    part: 'Part VIII',
    title: 'Statement of Revenue',
    status: data.contributions > 0 ? 'complete' : 'review',
    fields: [
      { line: '1c', label: 'Fundraising Events', value: data.eventRevenue, type: 'currency' },
      { line: '1f', label: 'Government Grants', value: data.grantIncome, type: 'currency' },
      { line: '1h', label: 'All Other Contributions', value: data.contributions, type: 'currency' },
      {
        line: '2a',
        label: 'Program Service Revenue',
        value: data.programRevenue,
        type: 'currency',
      },
    ],
  },
  {
    part: 'Part IX',
    title: 'Statement of Functional Expenses',
    status: data.totalExpenses > 0 ? 'complete' : 'review',
    fields: [
      {
        line: '25a',
        label: 'Program service expenses',
        value: data.programExpenses,
        type: 'currency',
      },
      {
        line: '25b',
        label: 'Management and general',
        value: data.managementExpenses,
        type: 'currency',
      },
      {
        line: '25c',
        label: 'Fundraising',
        value: data.fundraisingExpenses,
        type: 'currency',
      },
      {
        line: '25',
        label: 'Total Functional Expenses',
        value: data.totalExpenses,
        type: 'currency',
      },
    ],
  },
  {
    part: 'Part X',
    title: 'Balance Sheet',
    status: data.cashOnHand > 0 ? 'complete' : 'review',
    fields: [
      { line: '1', label: 'Cash (Non-Interest Bearing)', value: data.cashOnHand, type: 'currency' },
      { line: '16', label: 'Total Assets', value: data.totalAssets, type: 'currency' },
      { line: '26', label: 'Total Liabilities', value: data.totalLiabilities, type: 'currency' },
      { line: '33', label: 'Total Net Assets', value: data.netAssets, type: 'currency' },
    ],
  },
];
