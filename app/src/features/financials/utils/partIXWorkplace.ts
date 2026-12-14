/**
 * Part IX workplace rows for Tax & 990.
 * Built from build990Data totals — honest about estimate vs tagged spend.
 */

import { fmt } from './form990Utils';

export type PartIXColumn = {
  key: 'program' | 'management' | 'fundraising' | 'total';
  label: string;
  amount: number;
  share: number;
};

export type PartIXLine = {
  line: string;
  label: string;
  program: number;
  management: number;
  fundraising: number;
  total: number;
};

export type PartIXWorkplace = {
  columns: PartIXColumn[];
  lines: PartIXLine[];
  estimated: boolean;
  coveragePct: number;
  note: string;
};

type Data990Like = {
  programExpenses?: number;
  managementExpenses?: number;
  fundraisingExpenses?: number;
  totalExpenses?: number;
  functionalExpensesEstimated?: boolean;
  functionalCoverage?: number;
  estimatedLines?: string[];
};

export function buildPartIXWorkplace(data990: Data990Like | null | undefined): PartIXWorkplace {
  const program = Number(data990?.programExpenses || 0);
  const management = Number(data990?.managementExpenses || 0);
  const fundraising = Number(data990?.fundraisingExpenses || 0);
  const total = Number(data990?.totalExpenses || 0) || program + management + fundraising;
  const estimated = Boolean(data990?.functionalExpensesEstimated ?? true);
  const coveragePct = Math.round((data990?.functionalCoverage || 0) * 100);

  const share = (n: number) => (total > 0 ? n / total : 0);

  const columns: PartIXColumn[] = [
    { key: 'program', label: 'Program', amount: program, share: share(program) },
    { key: 'management', label: 'Management', amount: management, share: share(management) },
    {
      key: 'fundraising',
      label: 'Fundraising',
      amount: fundraising,
      share: share(fundraising),
    },
    { key: 'total', label: 'Total', amount: total, share: 1 },
  ];

  // Working-paper lines that mirror common Part IX functional columns.
  // Per-line object coding still lives in Spending › Inbox; this surface shows
  // the rolled functional schedule the 990 needs.
  const lines: PartIXLine[] = [
    {
      line: '1–24',
      label: 'Functional expenses (rolled)',
      program,
      management,
      fundraising,
      total,
    },
    {
      line: '25',
      label: 'Total functional expenses',
      program,
      management,
      fundraising,
      total,
    },
  ];

  const note = estimated
    ? data990?.estimatedLines?.[0] ||
      `Functional split uses a labeled 75/15/10 estimate (${coveragePct}% of expense dollars tagged). Tag function on spend to replace the estimate.`
    : `Functional split derived from tagged spend (${coveragePct}% coverage).`;

  return { columns, lines, estimated, coveragePct, note };
}

export function formatPartIXMoney(n: number): string {
  return fmt(n);
}
