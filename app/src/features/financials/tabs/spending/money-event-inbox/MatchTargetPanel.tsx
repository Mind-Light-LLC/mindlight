import React, { useMemo, useState } from 'react';
import CustomSelect from '@components/ui/CustomSelect';
import type { MatchKind, MatchTarget, PayrollPeriodOption } from './matchModel';

export type InvoiceOption = { id: string; label: string };
export type OverheadOption = { id: string; label: string };
export type ExpenseRequestOption = { id: string; label: string };

export type MatchTargetPanelProps = {
  invoices: InvoiceOption[];
  overhead: OverheadOption[];
  payrollPeriods: PayrollPeriodOption[];
  expenseRequests: ExpenseRequestOption[];
  saving: boolean;
  /** When set, an empty list is a failed read, not a confirmed zero. */
  listsFailed?: boolean;
  onMatch: (target: MatchTarget) => Promise<void>;
  onCancel: () => void;
};

const KIND_OPTIONS: { value: MatchKind; label: string }[] = [
  { value: 'vendor_invoice', label: 'Vendor invoice' },
  { value: 'recurring_expense', label: 'Overhead line' },
  { value: 'payroll_period', label: 'Payroll period' },
  { value: 'expense_request', label: 'Approved request' },
];

const MatchTargetPanel = ({
  invoices,
  overhead,
  payrollPeriods,
  expenseRequests,
  saving,
  listsFailed = false,
  onMatch,
  onCancel,
}: MatchTargetPanelProps) => {
  const [kind, setKind] = useState<MatchKind>('vendor_invoice');
  const [invoiceId, setInvoiceId] = useState('');
  const [overheadId, setOverheadId] = useState('');
  const [periodKey, setPeriodKey] = useState('');
  const [requestId, setRequestId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const periodOptions = useMemo(
    () =>
      payrollPeriods.map((p) => ({
        value: `${p.period_start}|${p.period_end}`,
        label: p.label,
      })),
    [payrollPeriods],
  );

  const canConfirm =
    !saving &&
    ((kind === 'vendor_invoice' && Boolean(invoiceId)) ||
      (kind === 'recurring_expense' && Boolean(overheadId)) ||
      (kind === 'payroll_period' && Boolean(periodKey)) ||
      (kind === 'expense_request' && Boolean(requestId)));

  const handleConfirm = async () => {
    setError(null);
    try {
      let target: MatchTarget;
      if (kind === 'vendor_invoice') {
        target = { kind, vendor_invoice_id: invoiceId };
      } else if (kind === 'recurring_expense') {
        target = { kind, recurring_expense_id: overheadId };
      } else if (kind === 'expense_request') {
        target = { kind, expense_request_id: requestId };
      } else {
        const [period_start, period_end] = periodKey.split('|');
        target = { kind, period_start, period_end };
      }
      await onMatch(target);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not match');
    }
  };

  return (
    <div
      style={{
        gridColumn: '1 / -1',
        display: 'grid',
        gridTemplateColumns: '1.2fr 1.6fr auto auto',
        gap: 8,
        alignItems: 'center',
        padding: '0.55rem 0 0.15rem',
      }}
    >
      <CustomSelect
        value={kind}
        onChange={(e) => setKind(e.target.value as MatchKind)}
        options={KIND_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
        aria-label="Match kind"
      />
      {kind === 'vendor_invoice' ? (
        <CustomSelect
          value={invoiceId}
          onChange={(e) => setInvoiceId(e.target.value)}
          options={[
            {
              value: '',
              label: listsFailed
                ? 'Could not load invoices'
                : invoices.length
                  ? 'Open invoice…'
                  : 'No open invoices',
            },
            ...invoices.map((i) => ({ value: i.id, label: i.label })),
          ]}
          aria-label="Invoice"
        />
      ) : null}
      {kind === 'recurring_expense' ? (
        <CustomSelect
          value={overheadId}
          onChange={(e) => setOverheadId(e.target.value)}
          options={[
            {
              value: '',
              label: listsFailed
                ? 'Could not load overhead'
                : overhead.length
                  ? 'Overhead line…'
                  : 'No overhead lines',
            },
            ...overhead.map((o) => ({ value: o.id, label: o.label })),
          ]}
          aria-label="Overhead line"
        />
      ) : null}
      {kind === 'payroll_period' ? (
        <CustomSelect
          value={periodKey}
          onChange={(e) => setPeriodKey(e.target.value)}
          options={[
            {
              value: '',
              label: listsFailed
                ? 'Could not load payroll periods'
                : periodOptions.length
                  ? 'Payroll period…'
                  : 'No payroll periods yet',
            },
            ...periodOptions,
          ]}
          aria-label="Payroll period"
        />
      ) : null}
      {kind === 'expense_request' ? (
        <CustomSelect
          value={requestId}
          onChange={(e) => setRequestId(e.target.value)}
          options={[
            {
              value: '',
              label: listsFailed
                ? 'Could not load requests'
                : expenseRequests.length
                  ? 'Approved request…'
                  : 'No approved requests waiting',
            },
            ...expenseRequests.map((r) => ({ value: r.id, label: r.label })),
          ]}
          aria-label="Approved expense request"
        />
      ) : null}
      <button
        type="button"
        onClick={() => void handleConfirm()}
        disabled={!canConfirm}
        style={{
          padding: '0.45rem 0.85rem',
          borderRadius: 8,
          border: canConfirm ? '1px solid rgba(34,197,94,0.35)' : '1px solid rgba(0,0,0,0.1)',
          background: canConfirm ? 'rgba(34,197,94,0.18)' : 'transparent',
          color: canConfirm ? '#059669' : 'var(--ml-color-text-muted, #999)',
          fontSize: '0.75rem',
          fontWeight: 700,
          cursor: canConfirm ? 'pointer' : 'not-allowed',
          whiteSpace: 'nowrap',
        }}
      >
        {saving ? 'Matching…' : 'Confirm match'}
      </button>
      <button
        type="button"
        onClick={onCancel}
        disabled={saving}
        style={{
          padding: '0.45rem 0.7rem',
          borderRadius: 8,
          border: '1px solid rgba(0,0,0,0.12)',
          background: 'transparent',
          color: 'var(--ml-color-text-muted, #666)',
          fontSize: '0.72rem',
          fontWeight: 700,
          cursor: 'pointer',
        }}
      >
        Cancel
      </button>
      {error ? (
        <div
          style={{
            gridColumn: '1 / -1',
            fontSize: '0.75rem',
            color: 'var(--ml-color-danger, #b91c1c)',
            fontWeight: 600,
          }}
        >
          {error}
        </div>
      ) : null}
    </div>
  );
};

export default MatchTargetPanel;
