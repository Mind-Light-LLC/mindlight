type EvidenceRow = Record<string, unknown>;

const POSTED = new Set(['approved', 'posted', 'completed', 'cleared', 'reconciled']);
const UNPOSTED = new Set([
  'pending',
  'draft',
  'void',
  'voided',
  'cancelled',
  'canceled',
  'rejected',
  'failed',
]);
const INCOME = new Set(['income', 'donation', 'grant_received']);
const EXPENSE = new Set(['expense', 'payroll', 'bill', 'purchase', 'reimbursement']);
const TRANSFER = new Set(['transfer', 'transfer_in', 'transfer_out']);
const COMPLETED_GIFT = new Set(['completed', 'succeeded', 'paid', 'success']);
const RESTRICTED = new Set([
  'restricted',
  'temporarily_restricted',
  'permanently_restricted',
  'temporarily',
  'permanently',
]);

const normalized = (value: unknown): string =>
  typeof value === 'string' ? value.trim().toLowerCase().replace(/\s+/g, '_') : '';
const cents = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

export function moneyValue(value: unknown): number | null {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

export function recordedCurrency(value: unknown): string | null {
  return typeof value === 'string' && /^[a-z]{3}$/i.test(value.trim())
    ? value.trim().toUpperCase()
    : null;
}

export function giftSampleTotals(rows: readonly EvidenceRow[]) {
  const currencies = new Set(rows.map((row) => recordedCurrency(row.currency)));
  const amounts = rows.map((row) => moneyValue(row.amount));
  if (
    rows.length === 0 ||
    currencies.size !== 1 ||
    currencies.has(null) ||
    amounts.includes(null)
  ) {
    return { giftSum: null, giftAverage: null, currency: null };
  }
  const total = amounts.reduce<number>((sum, amount) => sum + (amount ?? 0), 0);
  return {
    giftSum: cents(total),
    giftAverage: cents(total / rows.length),
    currency: [...currencies][0],
  };
}

export function summarizeFinancialEvidence(
  transactions: readonly EvidenceRow[],
  gifts: readonly EvidenceRow[],
  readLimit: number,
) {
  const ledgerComplete = transactions.length < readLimit;
  const giftScanComplete = gifts.length < readLimit;
  const incompleteness: string[] = [
    'Recorded period flows are not cash, net assets, or fund balances. Opening balances and reconciliation are unavailable.',
    'The ledger does not record currency here; its reporting currency and completeness of imported books are unverified.',
    'Restriction splits reflect stored classifications; defaults do not confirm donor or grant restrictions.',
  ];
  let moneyIn = 0;
  let moneyOut = 0;
  let restricted = 0;
  let unrestricted = 0;
  let unclassified = 0;
  let unclassifiedCount = 0;
  let postedCount = 0;
  let excludedCount = 0;
  let invalidCount = 0;
  let uncodedExpenseCount = 0;
  const spendByProgram = new Map<string, number>();

  for (const row of transactions) {
    const status = normalized(row.status);
    if (!POSTED.has(status)) {
      excludedCount += 1;
      if (!UNPOSTED.has(status)) invalidCount += 1;
      continue;
    }
    postedCount += 1;
    const type = normalized(row.transaction_type);
    if (TRANSFER.has(type)) continue;
    const amount = moneyValue(row.amount);
    if (amount === null || (!INCOME.has(type) && !EXPENSE.has(type))) {
      invalidCount += 1;
      continue;
    }
    if (INCOME.has(type)) {
      moneyIn += amount;
      const restriction = normalized(row.fund_type);
      if (RESTRICTED.has(restriction)) restricted += amount;
      else if (restriction === 'unrestricted') unrestricted += amount;
      else {
        unclassified += amount;
        unclassifiedCount += 1;
      }
      continue;
    }
    const spend = Math.abs(amount);
    moneyOut += spend;
    const program = typeof row.program_id === 'string' ? row.program_id.trim() : '';
    const area = typeof row.program_area === 'string' ? row.program_area.trim() : '';
    const key = program || (area ? `area:${area}` : 'unallocated');
    spendByProgram.set(key, (spendByProgram.get(key) ?? 0) + spend);
    if ((!program && !area) || !normalized(row.category)) uncodedExpenseCount += 1;
  }

  if (!ledgerComplete)
    incompleteness.push(
      'Transaction read reached its limit; complete period totals are unavailable.',
    );
  if (postedCount === 0)
    incompleteness.push('No posted ledger records in this query scope; period totals are unknown.');
  if (excludedCount)
    incompleteness.push(
      `${excludedCount} transaction(s) excluded because they are not in a recognized posted status.`,
    );
  if (invalidCount)
    incompleteness.push(
      `${invalidCount} transaction(s) have unknown status, amount, or direction; totals are unavailable.`,
    );
  if (unclassifiedCount)
    incompleteness.push(
      `${unclassifiedCount} income record(s) lack a recognized restriction classification.`,
    );
  if (uncodedExpenseCount)
    incompleteness.push(
      `${uncodedExpenseCount} posted expense(s) need program or category coding.`,
    );
  const usable = ledgerComplete && postedCount > 0 && invalidCount === 0;

  const completedGifts = gifts.filter((row) => COMPLETED_GIFT.has(normalized(row.status)));
  const giftsByCurrency = new Map<string, number>();
  let unknownGiftCount = 0;
  for (const row of completedGifts) {
    const currency = recordedCurrency(row.currency);
    const amount = moneyValue(row.amount);
    if (currency === null || amount === null) unknownGiftCount += 1;
    else giftsByCurrency.set(currency, (giftsByCurrency.get(currency) ?? 0) + amount);
  }
  if (!giftScanComplete)
    incompleteness.push(
      'Gift read reached its limit; complete gift receipt totals are unavailable.',
    );
  if (unknownGiftCount)
    incompleteness.push(`${unknownGiftCount} completed gift(s) lack a usable amount or currency.`);
  const unknownGiftStatus = gifts.some(
    (row) => !COMPLETED_GIFT.has(normalized(row.status)) && !UNPOSTED.has(normalized(row.status)),
  );
  if (unknownGiftStatus) incompleteness.push('Some gift completion statuses are unknown.');
  const giftTotalsComplete = giftScanComplete && unknownGiftCount === 0 && !unknownGiftStatus;

  return {
    measure: 'recorded_period_flows',
    moneyIn: usable ? cents(moneyIn) : null,
    moneyOut: usable ? cents(moneyOut) : null,
    currency: null,
    balances: null,
    incomeByRestriction: {
      restricted: usable && unclassifiedCount === 0 ? cents(restricted) : null,
      unrestricted: usable && unclassifiedCount === 0 ? cents(unrestricted) : null,
      unclassified: usable ? cents(unclassified) : null,
    },
    topPrograms: usable
      ? [...spendByProgram]
          .map(([programId, spend]) => ({
            programId,
            name: programId === 'unallocated' ? 'Unallocated' : programId.replace(/^area:/, ''),
            spend: cents(spend),
          }))
          .sort((a, b) => b.spend - a.spend)
          .slice(0, 5)
      : [],
    giftReceipts: {
      count: completedGifts.length,
      byCurrency: giftTotalsComplete
        ? [...giftsByCurrency]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([currency, amount]) => ({ currency, amount: cents(amount) }))
        : [],
      scope:
        'Separate completed gift records created in the query period; never added to ledger income.',
      complete: giftTotalsComplete,
    },
    coverage: { ledgerComplete, giftScanComplete, postedCount, excludedCount },
    incompleteness,
    uncodedExpenseCount,
  };
}
