import type { CSSProperties } from 'react';
import { openSidePortal, type SidePortalLiveDraftPayload } from '@features/phil';
import type { InvoiceRecord } from '../../../tabs/spending/VendorsInvoicesSection/types';
import { classifyAttributionNeeds } from '../../../utils/operatingFinanceModel';
import type { FinanceCardData } from '../../financeCardData';

export type SpendingLiveDraftPayload = SidePortalLiveDraftPayload & {
  domainLabel?: string;
  accentHex?: string;
  eyebrowLabel?: string;
  bodyLabel?: string;
  artifactKind?: string;
};

export const FINANCE_GREEN_HEX = '#22c55e';

export function openFinanceSidePortalDraft(
  payload: SpendingLiveDraftPayload,
  closePopup?: () => void,
): void {
  openSidePortal({ action: 'open', tab: 'live_draft', liveDraft: payload });
  if (
    typeof document !== 'undefined' &&
    !document.getElementById('ml-side-portal-card-workbench-slot')
  ) {
    closePopup?.();
  }
}

export function fmtDollars(amount: number): string {
  const n = Number.isFinite(amount) ? amount : 0;
  const rounded = Math.round(n * 100) / 100;
  const hasCents = Math.abs(rounded - Math.round(rounded)) > 0.005;
  const formatted = Math.abs(rounded).toLocaleString('en-US', {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  });
  return rounded < 0 ? `-$${formatted}` : `$${formatted}`;
}

export function fmtMinorCents(cents: number | null | undefined, currency = 'USD'): string {
  const safeCents = typeof cents === 'number' && Number.isFinite(cents) ? cents : 0;
  const dollars = safeCents / 100;
  if (currency && currency !== 'USD') {
    return `${currency} ${dollars.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return fmtDollars(dollars);
}

export function parseDollarsToCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/[$,\s]/g, '');
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const cents = Math.round(Number(cleaned) * 100);
  return cents > 0 && Number.isSafeInteger(cents) ? cents : null;
}

export type SpendingDeskFilter = 'all' | 'uncategorized' | 'program' | 'operations';

type TxnRow = FinanceCardData['transactions'][number] & {
  function_type?: string | null;
};

const isOpsCoded = (tx: TxnRow): boolean =>
  tx.function_type === 'management' || tx.function_type === 'fundraising';

const isProgramCoded = (tx: TxnRow): boolean =>
  Boolean(tx.program_id || String(tx.program_area ?? '').trim()) || tx.function_type === 'program';

export function filterSpendingExpenses(
  transactions: readonly TxnRow[],
  filter: SpendingDeskFilter,
): TxnRow[] {
  const expenses = (transactions ?? []).filter(
    (tx) => (tx?.transaction_type ?? 'expense') === 'expense',
  );
  if (filter === 'uncategorized') {
    return expenses.filter((tx) => !isOpsCoded(tx) && classifyAttributionNeeds(tx).needsAttention);
  }
  if (filter === 'program') {
    return expenses.filter((tx) => isProgramCoded(tx));
  }
  if (filter === 'operations') {
    return expenses.filter(
      (tx) =>
        isOpsCoded(tx) || (!classifyAttributionNeeds(tx).needsAttention && !isProgramCoded(tx)),
    );
  }
  return expenses;
}

export function buildVendorSpendMemoDraft(
  transactions: readonly TxnRow[],
  orgName?: string | null,
): SpendingLiveDraftPayload {
  const org = orgName?.trim() || 'Organization';
  const expenses = filterSpendingExpenses(transactions, 'all');
  const uncoded = filterSpendingExpenses(transactions, 'uncategorized');
  const totalSpend = expenses.reduce((s, tx) => s + Math.abs(Number(tx.amount) || 0), 0);
  const uncodedSpend = uncoded.reduce((s, tx) => s + Math.abs(Number(tx.amount) || 0), 0);
  const citations = [
    `Recorded expense count: ${expenses.length} (${fmtDollars(totalSpend)} total)`,
    `Uncategorized queue: ${uncoded.length} charges (${fmtDollars(uncodedSpend)})`,
    ...expenses.slice(0, 4).map((tx) => {
      const label = String(tx.vendor_name || tx.description || 'Expense');
      const bucket = String(tx.program_area || tx.category || 'Uncategorized');
      return `${label}: ${fmtDollars(Math.abs(Number(tx.amount) || 0))} (${bucket})`;
    }),
  ];
  const fallbackBody = [
    `${org} Vendor Spend and Expense Coding Memo`,
    '',
    `Total reviewed expenses: ${fmtDollars(totalSpend)} across ${expenses.length} recorded charges.`,
    `Remaining uncategorized items: ${uncoded.length} (${fmtDollars(uncodedSpend)}).`,
    'Program and operations coding rules have been applied directly from the Expense Coding Desk.',
  ].join('\n');

  return {
    id: `spending-vendor-memo-${expenses.length}`,
    kind: 'donor_brief',
    artifactKind: 'board-memo',
    eyebrowLabel: 'Vendor Spend Memo',
    bodyLabel: 'Expense Coding Summary',
    domainLabel: 'Finances',
    accentHex: FINANCE_GREEN_HEX,
    title: 'Vendor Spend and Coding Memo',
    audienceLabel: 'Finance Lead and Leadership',
    subject: `${org} vendor spend and expense coding review`,
    initialBody: fallbackBody,
    fallbackBody,
    prompt: `Draft a grounded Vendor Spend Memo for ${org} summarizing ${expenses.length} recorded expenses totaling ${fmtDollars(totalSpend)}, with ${uncoded.length} uncategorized charges (${fmtDollars(uncodedSpend)}). Do not use em dashes.`,
    citations,
    autoStream: true,
  };
}

export function buildVendorPaymentEmailDraft(
  bill: InvoiceRecord & { vendorLabel?: string },
  paymentRef: string,
  orgName?: string | null,
): SpendingLiveDraftPayload {
  const org = orgName?.trim() || 'our finance team';
  const vendorName = bill.vendorLabel || bill.vendors?.name || 'Accounts Receivable';
  const amtText = fmtMinorCents(bill.amount, bill.currency ?? 'USD');
  const invLabel = bill.invoice_number || bill.description || bill.id;
  const refLine = paymentRef.trim()
    ? `Payment reference: ${paymentRef.trim()}`
    : 'Status inquiry / scheduling update';
  const citations = [
    `Vendor: ${vendorName}`,
    `Invoice: ${invLabel} · Amount: ${amtText}`,
    `Status: ${bill.status} · Due date: ${bill.due_date || 'Not recorded'}`,
    refLine,
  ];
  const fallbackBody = [
    `Hello ${vendorName} team,`,
    '',
    `Writing from ${org} regarding invoice ${invLabel} for ${amtText} (status: ${bill.status}${bill.due_date ? `, due ${bill.due_date}` : ''}).`,
    paymentRef.trim()
      ? `Payment has been recorded under reference ${paymentRef.trim()}. Please confirm receipt on your ledger.`
      : 'Could you confirm your current remittance details and W-9 status so we can finalize settlement on schedule?',
    '',
    `Thank you,\n${org}`,
  ].join('\n');

  return {
    id: `bills-vendor-email-${bill.id}`,
    kind: 'stewardship_note',
    artifactKind: 'workspace-draft',
    eyebrowLabel: 'Accounts Payable Note',
    domainLabel: 'Finances',
    accentHex: FINANCE_GREEN_HEX,
    title: `${vendorName} Payment / Inquiry Email`,
    donorName: vendorName,
    audienceLabel: vendorName,
    subject: `Invoice ${invLabel} (${amtText}) update from ${org}`,
    initialBody: fallbackBody,
    fallbackBody,
    prompt: `Draft a clear vendor payment or inquiry email to ${vendorName} from ${org} regarding invoice ${invLabel} for ${amtText} (status: ${bill.status}, ${refLine}). Do not use em dashes.`,
    citations,
    autoStream: true,
  };
}

export const spendingDeskStyles: Record<string, CSSProperties> = {
  shell: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.85rem',
    padding: '1rem',
    borderRadius: '14px',
    border: '1px solid var(--ml-color-border-subtle)',
    background: 'var(--ml-color-surface-muted)',
    color: 'var(--ml-color-text-primary)',
  },
  headerRow: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.6rem',
  },
  rowCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.5rem',
    padding: '0.8rem',
    borderRadius: '12px',
    border: '1px solid var(--ml-color-border-subtle)',
    background: 'var(--ml-color-surface-elevated)',
  },
  pill: {
    padding: '0.36rem 0.78rem',
    borderRadius: '999px',
    border: '1px solid var(--ml-color-border-subtle)',
    background: 'var(--ml-color-surface-elevated)',
    color: 'var(--ml-color-text-primary)',
    fontSize: '0.77rem',
    fontWeight: 700,
    cursor: 'pointer',
  },
  pillActive: {
    padding: '0.36rem 0.78rem',
    borderRadius: '999px',
    border: `1px solid ${FINANCE_GREEN_HEX}`,
    background: 'rgba(34, 197, 94, 0.16)',
    color: 'var(--ml-color-text-primary)',
    fontSize: '0.77rem',
    fontWeight: 700,
    cursor: 'pointer',
  },
  portalBtn: {
    padding: '0.44rem 0.9rem',
    borderRadius: '999px',
    border: `1px solid ${FINANCE_GREEN_HEX}`,
    background: 'rgba(34, 197, 94, 0.16)',
    color: 'var(--ml-color-text-primary)',
    fontSize: '0.78rem',
    fontWeight: 700,
    cursor: 'pointer',
  },
  input: {
    padding: '0.42rem 0.6rem',
    borderRadius: '8px',
    border: '1px solid var(--ml-color-border-subtle)',
    background: 'var(--ml-color-surface-muted)',
    color: 'var(--ml-color-text-primary)',
    fontSize: '0.82rem',
    fontFamily: 'inherit',
  },
  receipt: {
    margin: 0,
    padding: '0.5rem 0.75rem',
    borderRadius: '10px',
    border: `1px solid ${FINANCE_GREEN_HEX}`,
    background: 'rgba(34, 197, 94, 0.12)',
    color: 'var(--ml-color-text-primary)',
    fontSize: '0.78rem',
    fontWeight: 600,
  },
};
