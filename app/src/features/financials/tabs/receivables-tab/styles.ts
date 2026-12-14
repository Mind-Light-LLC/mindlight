import type { CSSProperties } from 'react';
import type { PledgeWithInstallments } from '@api';
import { colors } from '@styles/tokens';

export const ACCENT = colors.financialManagementAccent;

export const CARD: CSSProperties = {
  border: '1px solid rgba(0,0,0,0.07)',
  borderRadius: '14px',
  background: 'var(--ml-color-bg-surface, #fff)',
  padding: '1.25rem',
};

export const money = (n: number): string => `$${Math.round(n).toLocaleString('en-US')}`;

export const titleStyle: CSSProperties = {
  fontSize: '0.86rem',
  fontWeight: 600,
  color: 'var(--ml-color-text-primary)',
};

export const detailStyle: CSSProperties = {
  fontSize: '0.76rem',
  color: 'var(--ml-color-text-muted)',
  marginTop: '0.1rem',
  lineHeight: 1.45,
};

export const rowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.75rem',
  padding: '0.65rem 0.75rem',
  borderRadius: '0.75rem',
  background: 'color-mix(in srgb, var(--ml-color-text-primary) 4%, transparent)',
};

export const overdueRowStyle: CSSProperties = {
  ...rowStyle,
  background: 'color-mix(in srgb, var(--ml-color-warning) 10%, transparent)',
  border: '1px solid color-mix(in srgb, var(--ml-color-warning) 28%, transparent)',
};

export const highlightRowStyle: CSSProperties = {
  ...rowStyle,
  gap: '0.85rem',
  padding: '0.85rem 1rem',
  borderRadius: '0.85rem',
  background: 'color-mix(in srgb, var(--ml-workspace-accent) 8%, transparent)',
  border: '1px solid color-mix(in srgb, var(--ml-workspace-accent) 22%, transparent)',
};

const pillBtnBase: CSSProperties = {
  height: '36px',
  padding: '0 0.9rem',
  borderRadius: '9999px',
  fontSize: '0.78rem',
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

export const outlineBtnStyle: CSSProperties = {
  ...pillBtnBase,
  border: '1px solid var(--ml-color-border-strong)',
  background: 'transparent',
  color: 'var(--ml-color-text-primary)',
};

export const actionBtnStyle: CSSProperties = {
  ...pillBtnBase,
  padding: '0 1rem',
  border: 0,
  background: 'var(--ml-color-accent-gold)',
  color: 'var(--ml-color-accent-gold-ink)',
  fontWeight: 700,
};

export const heroStatStyle: CSSProperties = {
  fontSize: '1.85rem',
  fontWeight: 800,
  letterSpacing: '-0.03em',
  lineHeight: 1,
  color: 'var(--ml-color-text-primary)',
  fontVariantNumeric: 'tabular-nums',
};

export const monthLabelStyle: CSSProperties = {
  fontSize: '0.68rem',
  fontWeight: 700,
  color: 'var(--ml-color-text-muted)',
};

export const dayLabelStyle: CSSProperties = {
  fontSize: '1.05rem',
  fontWeight: 800,
  lineHeight: 1.05,
  color: 'var(--ml-color-text-primary)',
};

export interface DueRowItem {
  id: string;
  pledgeId: string;
  donorName: string;
  amount: number;
  dueDate: string;
  monthShort: string;
  dayNum: string;
  sequenceNumber: number;
  totalInstallments: number;
  daysOverdue: number;
  overdue: boolean;
}

const DAY_MS = 86_400_000;

export function buildDueRows(
  pledges: PledgeWithInstallments[],
  now: Date = new Date(),
): DueRowItem[] {
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const rows: DueRowItem[] = [];

  for (const pledge of pledges) {
    if ((pledge.status ?? 'active') !== 'active') continue;
    const schedule = pledge.installments ?? [];
    const totalCount = Math.max(1, schedule.length);
    for (const inst of schedule) {
      const status = inst.status ?? 'scheduled';
      if (status !== 'scheduled' && status !== 'past_due') continue;
      const remaining = Math.max(0, Number(inst.amount ?? 0) - Number(inst.received_amount ?? 0));
      if (remaining <= 0 || !inst.due_date) continue;

      const parsed = new Date(inst.due_date);
      if (Number.isNaN(parsed.getTime())) continue;
      const dueUtc = Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate());
      const daysOverdue = Math.floor((todayUtc - dueUtc) / DAY_MS);
      const monthShort = parsed
        .toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })
        .toUpperCase();

      rows.push({
        id: String(inst.id ?? `${pledge.id}-${inst.sequence_number}`),
        pledgeId: pledge.id,
        donorName: pledge.donor_name ?? 'Unnamed donor',
        amount: remaining,
        dueDate: inst.due_date,
        monthShort,
        dayNum: String(parsed.getUTCDate()),
        sequenceNumber: Number(inst.sequence_number ?? 1),
        totalInstallments: totalCount,
        daysOverdue,
        overdue: daysOverdue > 0 || status === 'past_due',
      });
    }
  }

  return rows.sort((a, b) => Date.parse(a.dueDate) - Date.parse(b.dueDate));
}
