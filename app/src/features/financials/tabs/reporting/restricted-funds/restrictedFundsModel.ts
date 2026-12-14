import { orgLocalDate, utcDateOnly } from '@lib/orgLocalDate';

/**
 * Restricted funds rollforward, the pure half (T402, third template). For a
 * period, per restriction class and per named fund: what was held at the
 * start as recorded, what came in under a restriction, what was released
 * from restriction, and what is held at the end. ASC 958 vocabulary: net
 * assets with donor restrictions (purpose or time, and perpetual) and
 * without. Nothing is fetched here and nothing is guessed: income whose
 * restriction nobody recorded sits on its own "not classified" row, and a
 * period with no releases readable says so rather than reading as zero.
 */
export type RestrictionClass = 'purpose-or-time' | 'perpetual' | 'unclassified';

export interface RollforwardPeriod {
  /** Calendar days, YYYY-MM-DD, inclusive. */
  start: string;
  end: string;
  label: string;
  /** The select value. */
  key: string;
}
export interface FundRecord {
  id: string;
  name: string;
  restrictionType: string | null;
  netAssetClass: string | null;
  programId: string | null;
  purpose: string | null;
  expiresAt: string | null;
  /** The register's own current balance, entered by hand; not period-bound. */
  balance: number;
  status: string;
}
export interface ReleaseRecord {
  id: string;
  fundId: string | null;
  amount: number;
  releasedOn: string;
  satisfiedBy: string;
  note: string | null;
}
export interface InflowLike {
  amount?: number | string | null;
  transaction_type?: string | null;
  transaction_date?: string | null;
  fund_type?: string | null;
}
export interface DonationLike {
  amount?: number | string | null;
  status?: string | null;
  created_at?: string | null;
  fund_id?: string | null;
  fund_type?: string | null;
  is_restricted?: boolean | null;
}
export interface ClassRow {
  key: RestrictionClass;
  label: string;
  opening: number;
  additions: number;
  releases: number;
  closing: number;
  /** Rows behind additions in the period. */
  records: number;
}
export interface FundRow {
  id: string;
  name: string;
  classLabel: string;
  purpose: string;
  expiresAt: string | null;
  recordedBalance: number;
  additions: number;
  releases: number;
}
export interface RestrictedFundsRollforward {
  period: RollforwardPeriod;
  classes: ClassRow[];
  funds: FundRow[];
  restrictedOpening: number;
  restrictedAdditions: number;
  releases: number;
  restrictedClosing: number;
  unclassifiedAdditions: number;
  releaseRecords: number;
  /** The earliest dated record read, which bounds what "opening" can mean. */
  earliestRecord: string | null;
  issues: string[];
}

const INCOME_TYPES = new Set(['income', 'donation', 'grant_received']);
const COMPLETE_STATUSES = new Set(['', 'completed', 'succeeded', 'paid']);
const CLASS_LABEL: Record<RestrictionClass, string> = {
  'purpose-or-time': 'With donor restrictions: purpose or time',
  perpetual: 'With donor restrictions: perpetual',
  unclassified: 'Not classified',
};

const toNumber = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};
const day = (value: string | null | undefined): string | null => {
  if (!value) return null;
  const s = String(value);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
};
const utcDay = (date: Date): string => utcDateOnly(date);

/** The ledger's words for a restriction, read the way the board pack reads them. */
export function restrictionClass(
  value: string | null | undefined,
  isRestricted?: boolean | null,
): RestrictionClass | 'unrestricted' {
  const f = String(value ?? '')
    .toLowerCase()
    .replace(/\s+/g, '_');
  if (f === 'permanently_restricted' || f === 'permanently' || f === 'perpetual')
    return 'perpetual';
  if (f === 'temporarily_restricted' || f === 'temporarily' || f === 'restricted')
    return 'purpose-or-time';
  if (f === 'unrestricted' || f === 'without_donor_restrictions') return 'unrestricted';
  if (isRestricted === true) return 'purpose-or-time';
  if (isRestricted === false) return 'unrestricted';
  return 'unclassified';
}

/**
 * The organization's fiscal periods: the fiscal year to date and the last
 * complete fiscal year, from the month the year starts (1 = January).
 */
export function fiscalPeriods(
  fiscalYearStartMonth = 1,
  now: Date = new Date(),
): RollforwardPeriod[] {
  const month =
    Number.isInteger(fiscalYearStartMonth) &&
    fiscalYearStartMonth >= 1 &&
    fiscalYearStartMonth <= 12
      ? fiscalYearStartMonth
      : 1;
  const year = now.getUTCFullYear();
  const startYear = now.getUTCMonth() + 1 >= month ? year : year - 1;
  const period = (fromYear: number, toDate: Date | null): RollforwardPeriod => {
    const start = new Date(Date.UTC(fromYear, month - 1, 1));
    const yearEnd = new Date(Date.UTC(fromYear + 1, month - 1, 0));
    const fy = month === 1 ? String(fromYear) : String(fromYear + 1);
    return {
      key: toDate ? `fy${fy}-to-date` : `fy${fy}`,
      label: toDate ? `Fiscal year ${fy} to date` : `Fiscal year ${fy}`,
      start: utcDay(start),
      end: toDate ? orgLocalDate(toDate) : utcDay(yearEnd),
    };
  };
  return [period(startYear, now), period(startYear - 1, null)];
}

export function buildRestrictedFundsRollforward(input: {
  period: RollforwardPeriod;
  transactions: readonly InflowLike[];
  donations: readonly DonationLike[];
  funds: readonly FundRecord[];
  releases: readonly ReleaseRecord[];
  programNames?: Readonly<Record<string, string>>;
}): RestrictedFundsRollforward {
  const { period } = input;
  const fundById = new Map(input.funds.map((f) => [f.id, f]));
  const fundClass = (fund: FundRecord): RestrictionClass | 'unrestricted' =>
    restrictionClass(fund.restrictionType ?? fund.netAssetClass);
  const rows = new Map<RestrictionClass, ClassRow>(
    (['purpose-or-time', 'perpetual', 'unclassified'] as const).map((key) => [
      key,
      {
        key,
        label: CLASS_LABEL[key],
        opening: 0,
        additions: 0,
        releases: 0,
        closing: 0,
        records: 0,
      },
    ]),
  );
  const fundRows = new Map<string, FundRow>();
  for (const fund of input.funds) {
    const cls = fundClass(fund);
    if (cls === 'unrestricted' || fund.status === 'closed') continue;
    fundRows.set(fund.id, {
      id: fund.id,
      name: fund.name,
      classLabel: CLASS_LABEL[cls],
      purpose:
        fund.purpose?.trim() ||
        (fund.programId && input.programNames?.[fund.programId]) ||
        'Purpose not recorded',
      expiresAt: day(fund.expiresAt),
      recordedBalance: toNumber(fund.balance),
      additions: 0,
      releases: 0,
    });
  }
  let earliest: string | null = null;
  const seen = (when: string) => {
    if (!earliest || when < earliest) earliest = when;
  };
  const before = (when: string) => when < period.start;
  const within = (when: string) => when >= period.start && when <= period.end;

  const addInflow = (cls: RestrictionClass | 'unrestricted', when: string, amount: number) => {
    seen(when);
    if (cls === 'unrestricted') return;
    const row = rows.get(cls)!;
    if (before(when)) row.opening += amount;
    else if (within(when)) {
      row.additions += amount;
      row.records += 1;
    }
  };
  for (const txn of input.transactions) {
    if (!INCOME_TYPES.has(String(txn.transaction_type ?? ''))) continue;
    const when = day(txn.transaction_date);
    if (!when) continue;
    addInflow(restrictionClass(txn.fund_type), when, Math.abs(toNumber(txn.amount)));
  }
  for (const gift of input.donations) {
    if (!COMPLETE_STATUSES.has(String(gift.status ?? '').toLowerCase())) continue;
    const when = day(gift.created_at);
    if (!when) continue;
    const amount = Math.abs(toNumber(gift.amount));
    const fund = gift.fund_id ? fundById.get(gift.fund_id) : undefined;
    const cls = fund ? fundClass(fund) : restrictionClass(gift.fund_type, gift.is_restricted);
    addInflow(cls, when, amount);
    const fundRow = gift.fund_id ? fundRows.get(gift.fund_id) : undefined;
    if (fundRow && within(when)) fundRow.additions += amount;
  }
  let releaseRecords = 0;
  for (const release of input.releases) {
    const when = day(release.releasedOn);
    if (!when) continue;
    seen(when);
    const amount = Math.abs(toNumber(release.amount));
    const fund = release.fundId ? fundById.get(release.fundId) : undefined;
    const cls = fund ? fundClass(fund) : 'purpose-or-time';
    const row = rows.get(cls === 'unrestricted' ? 'purpose-or-time' : cls)!;
    if (before(when)) row.opening -= amount;
    else if (within(when)) {
      row.releases += amount;
      releaseRecords += 1;
      const fundRow = release.fundId ? fundRows.get(release.fundId) : undefined;
      if (fundRow) fundRow.releases += amount;
    }
  }
  const classes = [...rows.values()].map((row) => ({
    ...row,
    closing: row.opening + row.additions - row.releases,
  }));
  const restricted = classes.filter((row) => row.key !== 'unclassified');
  const sum = (pick: (row: ClassRow) => number) => restricted.reduce((t, row) => t + pick(row), 0);
  const unclassified = classes.find((row) => row.key === 'unclassified')!;
  const funds = [...fundRows.values()].sort(
    (a, b) => b.recordedBalance - a.recordedBalance || a.name.localeCompare(b.name),
  );

  const issues: string[] = [];
  if (!releaseRecords)
    issues.push(
      `No releases from restriction are readable for ${period.label}. Either none were recorded, or this account lacks the Funds capability; a founder, executive director, owner or admin reads every release.`,
    );
  if (unclassified.additions > 0)
    issues.push(
      `${unclassified.records} ${unclassified.records === 1 ? 'receipt' : 'receipts'} in the period ${unclassified.records === 1 ? 'carries' : 'carry'} no restriction class and ${unclassified.records === 1 ? 'sits' : 'sit'} on the "Not classified" row; the restricted totals exclude ${unclassified.records === 1 ? 'it' : 'them'}.`,
    );
  const unclassed = input.funds.filter(
    (f) => fundClass(f) === 'unclassified' && f.status !== 'closed',
  );
  if (unclassed.length)
    issues.push(
      `${unclassed.length} named ${unclassed.length === 1 ? 'fund carries' : 'funds carry'} no restriction class in the Funds register: ${unclassed.map((f) => f.name).join(', ')}.`,
    );
  if (earliest && earliest > period.start)
    issues.push(
      `The earliest record read is dated ${earliest}, after the period starts; the opening balances are what the ledger holds, not an audited carry-forward.`,
    );
  if (!earliest)
    issues.push(`No dated receipts or releases were read for ${period.label} or before it.`);

  return {
    period,
    classes,
    funds,
    restrictedOpening: sum((r) => r.opening),
    restrictedAdditions: sum((r) => r.additions),
    releases: sum((r) => r.releases),
    restrictedClosing: sum((r) => r.closing),
    unclassifiedAdditions: unclassified.additions,
    releaseRecords,
    earliestRecord: earliest,
    issues,
  };
}
