/**
 * Pledges -> contributions receivable.
 *
 * Pure. A pledge is an unconditional promise to give: revenue when promised,
 * and an asset for the unpaid part. A CONDITIONAL promise is neither, until the
 * barrier is met.
 *
 * The rule this file exists to enforce: `is_conditional` is a three-state field
 * and the third state is not "probably fine". NULL means the CRM never recorded
 * it, and a pledge we cannot confirm is unconditional is held OUT of the
 * receivable and counted separately. Recognising it would overstate both
 * revenue and assets, which is the exact error nonprofits are most often
 * pulled up on.
 */

export interface PledgeLike {
  id: string;
  donor_name: string | null;
  promised_at: string | null;
  total_amount: number | string | null;
  received_amount: number | string | null;
  /** NULL means the provider did not say. Never coerce it. */
  is_conditional: boolean | null;
  status: string | null;
  fund: string | null;
}

export interface InstallmentLike {
  pledge_id: string;
  due_date: string | null;
  amount: number | string | null;
  received_amount: number | string | null;
  status: string | null;
}

export interface MaturityBucket {
  dueYear: number;
  amountOutstanding: number;
  installmentCount: number;
  /** Due within twelve months of `asOf`: the current portion. */
  isCurrent: boolean;
}

export type AgingBucketKey = 'current' | 'd1_30' | 'd31_60' | 'd61_90' | 'd90_plus';

export interface AgingBucket {
  key: AgingBucketKey;
  label: string;
  amountOutstanding: number;
  installmentCount: number;
}

export interface NextDueInstallment {
  pledgeId: string;
  donorName: string | null;
  dueDate: string;
  amountOutstanding: number;
  /** Negative when the installment is already past due. */
  daysUntilDue: number;
}

export interface ReceivableSummary {
  /** Outstanding on pledges positively known to be unconditional. */
  recognised: number;
  /** Outstanding held back: conditional, or conditionality unstated. */
  withheld: number;
  conditionalCount: number;
  undeterminedCount: number;
  unconditionalCount: number;
  totalPromised: number;
  totalReceived: number;
  maturity: MaturityBucket[];
  currentPortion: number;
  nonCurrentPortion: number;
  /** Days-past-due aging for recognised outstanding installments only. */
  aging: AgingBucket[];
  /** Earliest outstanding recognised installment by due date, if any. */
  nextDue: NextDueInstallment | null;
  gaps: string[];
}

const num = (v: number | string | null | undefined): number => {
  const n = typeof v === 'string' ? Number.parseFloat(v) : (v ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const round2 = (n: number): number => Math.round(n * 100) / 100;

const outstanding = (p: PledgeLike): number =>
  Math.max(0, num(p.total_amount) - num(p.received_amount));

/** Only an active pledge is a receivable; written off and cancelled are not. */
export const isLivePledge = (p: PledgeLike): boolean => (p.status ?? 'active') === 'active';

const DAY_MS = 86_400_000;

const AGING_DEFS: readonly { key: AgingBucketKey; label: string }[] = [
  { key: 'current', label: 'Current' },
  { key: 'd1_30', label: '1-30 days' },
  { key: 'd31_60', label: '31-60 days' },
  { key: 'd61_90', label: '61-90 days' },
  { key: 'd90_plus', label: '90+ days' },
];

function agingKeyForDaysPastDue(daysPastDue: number): AgingBucketKey {
  if (daysPastDue <= 0) return 'current';
  if (daysPastDue <= 30) return 'd1_30';
  if (daysPastDue <= 60) return 'd31_60';
  if (daysPastDue <= 90) return 'd61_90';
  return 'd90_plus';
}

function utcDayStamp(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export function buildReceivableSummary(
  pledges: readonly PledgeLike[],
  installments: readonly InstallmentLike[],
  asOf: Date = new Date(),
): ReceivableSummary {
  const live = pledges.filter(isLivePledge);
  const donorById = new Map(live.map((p) => [p.id, p.donor_name]));

  let recognised = 0;
  let withheld = 0;
  let conditionalCount = 0;
  let undeterminedCount = 0;
  let unconditionalCount = 0;
  let totalPromised = 0;
  let totalReceived = 0;

  const recognisedIds = new Set<string>();

  for (const p of live) {
    totalPromised += num(p.total_amount);
    totalReceived += num(p.received_amount);
    const out = outstanding(p);

    if (p.is_conditional === false) {
      unconditionalCount += 1;
      recognised += out;
      recognisedIds.add(p.id);
    } else if (p.is_conditional === true) {
      conditionalCount += 1;
      withheld += out;
    } else {
      undeterminedCount += 1;
      withheld += out;
    }
  }

  // Maturity, aging, and next-due cover ONLY recognised pledges. Scheduling or
  // aging money we have not recognised would put a figure on the balance sheet
  // by the back door.
  const cutoff = new Date(asOf);
  cutoff.setFullYear(cutoff.getFullYear() + 1);
  const asOfDay = utcDayStamp(asOf);

  const byYear = new Map<number, { amount: number; count: number }>();
  const agingTotals = new Map<AgingBucketKey, { amount: number; count: number }>();
  for (const def of AGING_DEFS) agingTotals.set(def.key, { amount: 0, count: 0 });

  let nextDue: NextDueInstallment | null = null;

  for (const i of installments) {
    if (!recognisedIds.has(i.pledge_id)) continue;
    if (!i.due_date) continue;
    const status = i.status ?? 'scheduled';
    if (status !== 'scheduled' && status !== 'past_due') continue;
    const remaining = num(i.amount) - num(i.received_amount);
    if (remaining <= 0) continue;

    const due = new Date(i.due_date);
    if (Number.isNaN(due.getTime())) continue;
    const year = due.getUTCFullYear();
    const b = byYear.get(year) ?? { amount: 0, count: 0 };
    b.amount += remaining;
    b.count += 1;
    byYear.set(year, b);

    const daysPastDue = Math.floor((asOfDay - utcDayStamp(due)) / DAY_MS);
    const key = agingKeyForDaysPastDue(daysPastDue);
    const age = agingTotals.get(key)!;
    age.amount += remaining;
    age.count += 1;

    const daysUntilDue = -daysPastDue;
    if (
      !nextDue ||
      due.getTime() < new Date(nextDue.dueDate).getTime() ||
      (due.getTime() === new Date(nextDue.dueDate).getTime() &&
        remaining > nextDue.amountOutstanding)
    ) {
      nextDue = {
        pledgeId: i.pledge_id,
        donorName: donorById.get(i.pledge_id) ?? null,
        dueDate: i.due_date,
        amountOutstanding: round2(remaining),
        daysUntilDue,
      };
    }
  }

  const maturity: MaturityBucket[] = [...byYear.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([dueYear, b]) => ({
      dueYear,
      amountOutstanding: round2(b.amount),
      installmentCount: b.count,
      isCurrent: dueYear <= cutoff.getUTCFullYear(),
    }));

  const aging: AgingBucket[] = AGING_DEFS.map((def) => {
    const t = agingTotals.get(def.key)!;
    return {
      key: def.key,
      label: def.label,
      amountOutstanding: round2(t.amount),
      installmentCount: t.count,
    };
  });

  const currentPortion = round2(
    maturity.filter((m) => m.isCurrent).reduce((s, m) => s + m.amountOutstanding, 0),
  );
  const nonCurrentPortion = round2(
    maturity.filter((m) => !m.isCurrent).reduce((s, m) => s + m.amountOutstanding, 0),
  );

  const gaps: string[] = [];

  if (undeterminedCount > 0) {
    gaps.push(
      `${undeterminedCount} of ${live.length} pledges do not say whether they are conditional, ` +
        'because the CRM does not record it. They are held out of contributions receivable until ' +
        'someone confirms they are unconditional. A conditional promise is not revenue.',
    );
  }
  if (conditionalCount > 0) {
    gaps.push(
      `${conditionalCount} pledge(s) are conditional and are correctly excluded. They become ` +
        'revenue only once the condition is met.',
    );
  }

  const recognisedWithoutSchedule = live.filter(
    (p) => recognisedIds.has(p.id) && !installments.some((i) => i.pledge_id === p.id),
  ).length;
  if (recognisedWithoutSchedule > 0) {
    gaps.push(
      `${recognisedWithoutSchedule} recognised pledge(s) carry no payment schedule, so their ` +
        'balance cannot be split into current and non-current on the statement.',
    );
  }

  return {
    recognised: round2(recognised),
    withheld: round2(withheld),
    conditionalCount,
    undeterminedCount,
    unconditionalCount,
    totalPromised: round2(totalPromised),
    totalReceived: round2(totalReceived),
    maturity,
    currentPortion,
    nonCurrentPortion,
    aging,
    nextDue,
    gaps,
  };
}
