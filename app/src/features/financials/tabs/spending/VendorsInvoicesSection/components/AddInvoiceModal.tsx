import React, { useEffect, useId, useState } from 'react';
import { FileText } from 'lucide-react';
import { CurrencySelect } from '@components/ui/CurrencySelect';
import DatePicker from '@components/ui/DatePicker';
import { Modal } from '@components/ui/Modal';
import { parseApprovalAmount } from '../../../../approvals/approvalMoney';
import type { InvoiceRecord } from '../types';

import { addVendorInputStyle, addVendorLabelStyle } from '../styles/addVendorFormStyles';
import { chrome } from '../styles/workplaceChrome';

import { FINANCIAL_NEUTRAL_SURFACE } from '../../../../theme/financialGlassTheme';
export interface AddInvoiceFormValues {
  description: string;
  amountDollars: string;
  invoice_date: string;
  currency: string;
  due_date: string;
  invoice_number: string;
}

export interface AddInvoiceModalProps {
  isOpen: boolean;
  vendorName: string;
  saving: boolean;
  invoice?: InvoiceRecord | null;
  error?: string | null;
  onClose: () => void;
  onAdd: (form: AddInvoiceFormValues) => void;
}

const inputStyle = { ...addVendorInputStyle, minHeight: 44 };
const labelStyle = { ...addVendorLabelStyle, color: 'inherit', opacity: 0.75 };

const initial = (invoice?: InvoiceRecord | null): AddInvoiceFormValues => ({
  description: invoice?.description ?? '',
  amountDollars: typeof invoice?.amount === 'number' ? (invoice.amount / 100).toFixed(2) : '',
  invoice_date: invoice?.invoice_date ?? '',
  currency: invoice?.currency ?? '',
  due_date: invoice?.due_date ?? '',
  invoice_number: invoice?.invoice_number ?? '',
});

const AddInvoiceModal = ({
  isOpen,
  vendorName,
  saving,
  invoice,
  error,
  onClose,
  onAdd,
}: AddInvoiceModalProps) => {
  const [form, setForm] = useState(() => initial(invoice));
  const id = useId();

  useEffect(() => {
    setForm(initial(invoice));
  }, [isOpen, invoice]);

  const amountOk = parseApprovalAmount(form.amountDollars) !== null;
  const canSubmit =
    Boolean(form.description.trim() && form.invoice_date) &&
    /^[A-Z]{3}$/.test(form.currency) &&
    amountOk &&
    !saving;
  const title = invoice ? 'Edit invoice details' : 'Draft invoice';

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="md" aria-label={title}>
      <Modal.Header
        title={title}
        subtitle={`for ${vendorName}`}
        icon={FileText}
        onClose={onClose}
      />
      <Modal.Body padding="md">
        {error && <p role="alert">{error}</p>}
        {invoice && <p>Changing these details requires fresh approval.</p>}
        <div style={{ display: 'grid', gap: '1rem' }}>
          <div>
            <label htmlFor={`${id}-description`} style={labelStyle}>
              Description *
            </label>
            <input
              id={`${id}-description`}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="March media production"
              style={inputStyle}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
            <div>
              <label htmlFor={`${id}-amount`} style={labelStyle}>
                Amount *
              </label>
              <input
                id={`${id}-amount`}
                aria-invalid={Boolean(form.amountDollars) && !amountOk}
                aria-describedby={`${id}-amount-help`}
                value={form.amountDollars}
                onChange={(e) => setForm((p) => ({ ...p, amountDollars: e.target.value }))}
                placeholder="1250.00"
                style={inputStyle}
                inputMode="decimal"
              />
              {form.amountDollars && !amountOk && (
                <small id={`${id}-amount-help`}>
                  Enter a positive amount with up to 2 decimal places, no greater than
                  21,474,836.47.
                </small>
              )}
            </div>
            <div>
              <label htmlFor={`${id}-due`} style={labelStyle}>
                Due date
              </label>
              <DatePicker
                id={`${id}-due`}
                aria-label="Due date"
                value={form.due_date}
                onChange={(due_date) => setForm((p) => ({ ...p, due_date }))}
              />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
            <div>
              <label htmlFor={`${id}-date`} style={labelStyle}>
                Invoice date *
              </label>
              <DatePicker
                id={`${id}-date`}
                aria-label="Invoice date"
                value={form.invoice_date}
                onChange={(invoice_date) => setForm((previous) => ({ ...previous, invoice_date }))}
              />
            </div>
            <div>
              <label htmlFor={`${id}-currency`} style={labelStyle}>
                Currency *
              </label>
              <CurrencySelect
                id={`${id}-currency`}
                aria-label="Currency"
                value={form.currency}
                onChange={(currency) => setForm((previous) => ({ ...previous, currency }))}
              />
            </div>
          </div>
          <div>
            <label htmlFor={`${id}-number`} style={labelStyle}>
              Invoice number
            </label>
            <input
              id={`${id}-number`}
              value={form.invoice_number}
              onChange={(e) => setForm((p) => ({ ...p, invoice_number: e.target.value }))}
              placeholder="optional"
              style={inputStyle}
            />
          </div>
        </div>
      </Modal.Body>
      <Modal.Footer align="end">
        <button
          type="button"
          onClick={onClose}
          style={{
            minHeight: 44,
            padding: '0.6rem 1.25rem',
            borderRadius: 12,
            border: '1px solid rgba(0,0,0,0.08)',
            background: FINANCIAL_NEUTRAL_SURFACE.background,
            fontWeight: 700,
            fontSize: '0.82rem',
            cursor: 'pointer',
            color: 'inherit',
          }}
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!canSubmit}
          onClick={() => onAdd(form)}
          style={{
            minHeight: 44,
            padding: '0.6rem 1.25rem',
            borderRadius: 12,
            border: 'none',
            background: canSubmit ? chrome.infoSolid : chrome.disabledBg,
            color: canSubmit ? chrome.infoTextOnSolid : chrome.disabledText,
            fontWeight: 700,
            fontSize: '0.82rem',
            cursor: canSubmit ? 'pointer' : 'not-allowed',
          }}
        >
          {saving ? 'Saving...' : invoice ? 'Save details' : 'Create draft'}
        </button>
      </Modal.Footer>
    </Modal>
  );
};

export default AddInvoiceModal;
