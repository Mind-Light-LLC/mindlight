import { formatOrgMoney, type OrgMoneyRow } from '@/lib/jurisdiction/formatOrgMoney';

export type FundTypeOption = 'unrestricted' | 'temporarily_restricted' | 'permanently_restricted';

export const FUND_TYPE_OPTIONS: { value: FundTypeOption; label: string }[] = [
  { value: 'unrestricted', label: 'Unrestricted' },
  { value: 'temporarily_restricted', label: 'Temporarily restricted' },
  { value: 'permanently_restricted', label: 'Permanently restricted' },
];

export function formatTxnAmount(
  amount: number | string | null | undefined,
  org?: OrgMoneyRow,
): string {
  const n = typeof amount === 'string' ? Number(amount) : Number(amount ?? 0);
  if (!Number.isFinite(n)) return formatOrgMoney(org, 0, { maximumFractionDigits: 2 });
  return formatOrgMoney(org, n, { maximumFractionDigits: 2 });
}

export function formatTxnDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
