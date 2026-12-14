/**
 * Board money pack figures (Wave 2). Pure builder behind the board package
 * snapshot (tabs/reporting/board-package) and Phil's get_board_money_pack
 * capability. The panel that rendered this pack on the Reporting tab and its
 * .txt formatter were retired on 2026-09-22 (T401); the Studio board package
 * is the one document prepared from these figures.
 */

import { classifyAttributionNeeds, type AttributionTxnLike } from './operatingFinanceModel';

export type BoardMoneyPackPeriod = { start: string; end: string };

export type BoardMoneyPackProgramRow = {
  programId: string;
  name: string;
  spend: number;
};

export type BoardMoneyPackCitation = {
  id: string;
  figure: string;
  value: number;
  source: string;
  recordCount: number;
  detail: string;
};

export type BoardMoneyPack = {
  period: BoardMoneyPackPeriod;
  moneyIn: number;
  moneyOut: number;
  restricted: number;
  unrestricted: number;
  topPrograms: BoardMoneyPackProgramRow[];
  incompleteness: string[];
  uncodedExpenseCount: number;
  asOf: string;
  /** Source rows behind each headline figure. Never invent counts. */
  citations: BoardMoneyPackCitation[];
};

export type BoardPackTxn = AttributionTxnLike & {
  amount?: number | string | null;
  transaction_date?: string | null;
  fund_type?: string | null;
  program_id?: string | null;
  program_area?: string | null;
};

export type BoardPackDonation = {
  amount?: number | string | null;
  status?: string | null;
  created_at?: string | null;
  fund_type?: string | null;
  is_restricted?: boolean | null;
};

const EXPENSE = 'expense';
const INCOME = 'income';

function toNum(v: unknown): number {
  const n = typeof v === 'string' ? Number(v) : Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function inPeriod(iso: string | null | undefined, start: Date, end: Date): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return false;
  return t >= start.getTime() && t <= end.getTime();
}

function isRestrictedFund(
  fundType: string | null | undefined,
  isRestricted?: boolean | null,
): boolean {
  if (isRestricted === true) return true;
  const f = String(fundType ?? '')
    .toLowerCase()
    .replace(/\s+/g, '_');
  // Do not use includes('restrict'): "unrestricted" contains that substring.
  return (
    f === 'temporarily_restricted' ||
    f === 'permanently_restricted' ||
    f === 'temporarily' ||
    f === 'permanently' ||
    f === 'restricted'
  );
}

export function defaultBoardPackPeriod(
  asOf: Date = new Date(),
  windowDays = 90,
): BoardMoneyPackPeriod {
  const end = new Date(asOf);
  const start = new Date(asOf);
  start.setUTCDate(start.getUTCDate() - windowDays);
  return { start: start.toISOString(), end: end.toISOString() };
}

/**
 * Build a board-facing money summary from transactions + donations.
 * Incomplete links are listed, never filled with invented numbers.
 */
export function buildBoardMoneyPack(input: {
  transactions?: readonly BoardPackTxn[] | null;
  donations?: readonly BoardPackDonation[] | null;
  programNames?: Record<string, string> | null;
  period?: BoardMoneyPackPeriod | null;
  asOf?: Date | string | null;
  topN?: number;
}): BoardMoneyPack {
  const asOfDate =
    input.asOf instanceof Date ? input.asOf : input.asOf ? new Date(input.asOf) : new Date();
  const period = input.period ?? defaultBoardPackPeriod(asOfDate);
  const start = new Date(period.start);
  const end = new Date(period.end);
  const txns = input.transactions ?? [];
  const donations = input.donations ?? [];
  const names = input.programNames ?? {};
  const topN = input.topN ?? 5;

  let moneyIn = 0;
  let moneyOut = 0;
  let restricted = 0;
  let unrestricted = 0;
  let incomeTxnCount = 0;
  let expenseTxnCount = 0;
  let donationCount = 0;
  let restrictedRecordCount = 0;
  let unrestrictedRecordCount = 0;
  const spendByProgram: Record<string, number> = {};

  for (const t of txns) {
    if (!inPeriod(t.transaction_date, start, end)) continue;
    const amt = Math.abs(toNum(t.amount));
    const tt = String(t.transaction_type ?? EXPENSE);
    if (tt === INCOME || tt === 'donation' || tt === 'grant_received') {
      moneyIn += amt;
      incomeTxnCount += 1;
      if (isRestrictedFund(t.fund_type)) {
        restricted += amt;
        restrictedRecordCount += 1;
      } else {
        unrestricted += amt;
        unrestrictedRecordCount += 1;
      }
    } else if (tt === EXPENSE || tt === 'payroll' || tt === 'bill') {
      moneyOut += amt;
      expenseTxnCount += 1;
      const pid = t.program_id
        ? String(t.program_id)
        : t.program_area
          ? `area:${t.program_area}`
          : 'unallocated';
      spendByProgram[pid] = (spendByProgram[pid] ?? 0) + amt;
    }
  }

  for (const d of donations) {
    const status = String(d.status ?? 'completed').toLowerCase();
    if (status && status !== 'completed' && status !== 'succeeded' && status !== 'paid') continue;
    if (!inPeriod(d.created_at, start, end)) continue;
    const amt = Math.abs(toNum(d.amount));
    moneyIn += amt;
    donationCount += 1;
    if (isRestrictedFund(d.fund_type, d.is_restricted)) {
      restricted += amt;
      restrictedRecordCount += 1;
    } else {
      unrestricted += amt;
      unrestrictedRecordCount += 1;
    }
  }

  const topPrograms: BoardMoneyPackProgramRow[] = Object.entries(spendByProgram)
    .map(([programId, spend]) => ({
      programId,
      name:
        names[programId] ||
        (programId.startsWith('area:')
          ? programId.slice(5)
          : programId === 'unallocated'
            ? 'Unallocated'
            : programId),
      spend: Math.round(spend * 100) / 100,
    }))
    .sort((a, b) => b.spend - a.spend)
    .slice(0, topN);

  const uncodedExpenseCount = txns.filter(
    (t) => inPeriod(t.transaction_date, start, end) && classifyAttributionNeeds(t).needsAttention,
  ).length;

  const incompleteness: string[] = [];
  if (txns.length === 0 && donations.length === 0) {
    incompleteness.push('No transactions or donations in range; pack is empty by design.');
  }
  if (uncodedExpenseCount > 0) {
    incompleteness.push(
      `${uncodedExpenseCount} expense(s) in period still need program or category coding.`,
    );
  }
  if (spendByProgram.unallocated && spendByProgram.unallocated > 0) {
    incompleteness.push('Some spend is not linked to a program.');
  }
  if (restricted === 0 && unrestricted === 0 && moneyIn > 0) {
    incompleteness.push('Restriction split unavailable; income counted without fund type.');
  }

  const moneyInRounded = Math.round(moneyIn * 100) / 100;
  const moneyOutRounded = Math.round(moneyOut * 100) / 100;
  const restrictedRounded = Math.round(restricted * 100) / 100;
  const unrestrictedRounded = Math.round(unrestricted * 100) / 100;
  const periodLabel = `${period.start.slice(0, 10)} to ${period.end.slice(0, 10)}`;

  const citations: BoardMoneyPackCitation[] = [
    {
      id: 'money_in',
      figure: 'Money in',
      value: moneyInRounded,
      source: 'ledger_income+donations',
      recordCount: incomeTxnCount + donationCount,
      detail: `${incomeTxnCount} income txn(s) + ${donationCount} donation(s) in ${periodLabel}`,
    },
    {
      id: 'money_out',
      figure: 'Money out',
      value: moneyOutRounded,
      source: 'ledger_expenses',
      recordCount: expenseTxnCount,
      detail: `${expenseTxnCount} expense/payroll/bill txn(s) in ${periodLabel}`,
    },
    {
      id: 'restricted_in',
      figure: 'Restricted in',
      value: restrictedRounded,
      source: 'fund_type',
      recordCount: restrictedRecordCount,
      detail: `${restrictedRecordCount} restricted income/donation record(s)`,
    },
    {
      id: 'unrestricted_in',
      figure: 'Unrestricted in',
      value: unrestrictedRounded,
      source: 'fund_type',
      recordCount: unrestrictedRecordCount,
      detail: `${unrestrictedRecordCount} unrestricted income/donation record(s)`,
    },
    ...topPrograms.map((p) => ({
      id: `program_${p.programId}`,
      figure: `Program spend · ${p.name}`,
      value: p.spend,
      source: 'program_id|program_area',
      recordCount: 1,
      detail: `Rollup of coded spend attributed to ${p.name}`,
    })),
  ];

  return {
    period,
    moneyIn: moneyInRounded,
    moneyOut: moneyOutRounded,
    restricted: restrictedRounded,
    unrestricted: unrestrictedRounded,
    topPrograms,
    incompleteness,
    uncodedExpenseCount,
    asOf: asOfDate.toISOString(),
    citations,
  };
}
