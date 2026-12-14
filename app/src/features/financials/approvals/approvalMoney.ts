export function parseApprovalAmount(value: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match || match[1].length > 8) return null;
  const cents = BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'));
  return cents > 0n && cents <= 2147483647n ? Number(cents) : null;
}

function decimal(cents: bigint): string {
  return `${(cents / 100n).toLocaleString('en-US')}.${(cents % 100n).toString().padStart(2, '0')}`;
}

export function formatApprovalAmount(
  amount: number | null | undefined,
  currency?: string | null,
): string {
  if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount <= 0)
    return 'Amount unavailable';
  const label = currency && /^[A-Z]{3}$/.test(currency) ? currency : 'Currency not recorded';
  return `${label} ${decimal(BigInt(amount))}`;
}

export interface ApprovalMoneySummary {
  count: number;
  label: string;
}

export function summarizeApprovalMoney(
  rows: ReadonlyArray<{ amount?: number | null; currency?: string | null }>,
): ApprovalMoneySummary {
  const totals = new Map<string, bigint>();
  let incomplete = 0;
  for (const { amount, currency } of rows) {
    if (
      typeof amount !== 'number' ||
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      !currency ||
      !/^[A-Z]{3}$/.test(currency)
    ) {
      incomplete += 1;
      continue;
    }
    totals.set(currency, (totals.get(currency) ?? 0n) + BigInt(amount));
  }
  const labels = [...totals]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, cents]) => `${currency} ${decimal(cents)}`);
  if (incomplete) labels.push(`${incomplete} incomplete`);
  return { count: rows.length, label: labels.join(' · ') || 'No recorded invoices' };
}
