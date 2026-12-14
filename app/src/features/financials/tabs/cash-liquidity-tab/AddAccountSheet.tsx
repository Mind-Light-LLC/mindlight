import React from 'react';
import { GlassSheet } from '@components/ui/glass';
import { useToast } from '@components/ui/Toast';
import { manualFinancialAccountsApi } from '@api';
import type { ManualCashAccountType } from '@api/domains/manualFinancialAccountTypes';

import { FINANCIAL_TAB_ACCENT } from '../../theme/financialGlassTheme';
import { CurrencySelect } from '@components/ui/CurrencySelect';
import { orgLocalDate } from '@lib/orgLocalDate';
import DatePicker from '@components/ui/DatePicker';
import { Field, SelectField, TextField } from '../income/income-channels/recordIncomeFields';

/**
 * Record or correct one bank or cash balance by hand.
 *
 * This is the door for an organization that will not connect its books on day
 * one: a Cash view with real numbers, entered by a person, never dressed up as
 * a bank feed. The API behind it (`manualFinancialAccountsApi`, landed
 * 2026-09-11 with no caller) refuses a future date, a balance not in whole
 * cents and an implicit currency; the checks below say the same things before
 * the round trip so the person fixes the field, not the request.
 *
 * Edit and archive carry `expectedUpdatedAt`, the row's revision: a save that
 * lands on a row someone else changed is refused by the API with a sentence,
 * and that sentence is shown here rather than a stale balance being kept.
 */

export interface EditableCashAccount {
  id: string;
  name: string;
  institution_name?: string | null;
  account_type?: string | null;
  balance: number;
  currency?: string | null;
  as_of?: string | null;
  updated_at: string;
}

export interface AddAccountSheetProps {
  open: boolean;
  nonprofitId?: string | null;
  /** When set, the sheet corrects this account instead of recording a new one. */
  account?: EditableCashAccount | null;
  onClose: () => void;
  /** Fired after a save lands, so the tab refetches instead of guessing. */
  onSaved: () => void;
}

interface Draft {
  name: string;
  institutionName: string;
  accountType: ManualCashAccountType;
  balance: string;
  currency: string;
  asOf: string;
}

const TYPE_OPTIONS: ReadonlyArray<{ value: ManualCashAccountType; label: string }> = [
  { value: 'checking', label: 'Checking' },
  { value: 'savings', label: 'Savings' },
  { value: 'cash', label: 'Cash on hand' },
];

const todayIso = (): string => orgLocalDate();

const isCashType = (value: unknown): value is ManualCashAccountType =>
  value === 'checking' || value === 'savings' || value === 'cash';

function draftFrom(account: EditableCashAccount | null | undefined): Draft {
  if (!account) {
    return {
      name: '',
      institutionName: '',
      accountType: 'checking',
      balance: '',
      currency: 'USD',
      asOf: todayIso(),
    };
  }
  return {
    name: account.name,
    institutionName: account.institution_name ?? '',
    accountType: isCashType(account.account_type) ? account.account_type : 'checking',
    balance: account.balance.toFixed(2),
    currency: account.currency ?? 'USD',
    asOf: account.as_of ? account.as_of.slice(0, 10) : todayIso(),
  };
}

/** Field-level checks in the same words the API uses, so nothing is learned twice. */
export function validateDraft(draft: Draft): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!draft.name.trim()) errors.name = 'Enter an account name.';
  const balance = Number(draft.balance);
  if (draft.balance.trim() === '' || !Number.isFinite(balance)) {
    errors.balance = 'Enter a valid balance.';
  } else if (Number(balance.toFixed(2)) !== balance) {
    errors.balance = 'Enter the balance in whole cents.';
  }
  if (!/^[A-Za-z]{3}$/.test(draft.currency.trim())) {
    errors.currency = 'Enter an explicit three-letter currency code.';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.asOf)) errors.asOf = 'Enter the balance date.';
  else if (draft.asOf > todayIso()) errors.asOf = 'A recorded balance cannot have a future date.';
  return errors;
}

const AddAccountSheet = ({
  open,
  nonprofitId,
  account,
  onClose,
  onSaved,
}: AddAccountSheetProps) => {
  const toast = useToast();
  const [draft, setDraft] = React.useState<Draft>(() => draftFrom(account));
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [submitting, setSubmitting] = React.useState(false);
  const [failure, setFailure] = React.useState<string | null>(null);

  // One request id per opening: the API treats it as the row id, so a double
  // submit reads back the row it already wrote instead of writing a second.
  const requestId = React.useRef<string>('');
  React.useEffect(() => {
    if (!open) return;
    setDraft(draftFrom(account));
    setErrors({});
    setFailure(null);
    requestId.current = globalThis.crypto?.randomUUID?.() ?? '';
  }, [open, account]);

  const set = <K extends keyof Draft>(field: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [field]: value }));

  const editing = Boolean(account);
  const title = editing ? 'Correct a cash account' : 'Record a cash account';

  const submit = async () => {
    setFailure(null);
    if (!nonprofitId) {
      setFailure('This workspace is still loading. Try again in a moment.');
      return;
    }
    const fieldErrors = validateDraft(draft);
    if (Object.keys(fieldErrors).length) {
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    setSubmitting(true);
    const values = {
      name: draft.name.trim(),
      institutionName: draft.institutionName.trim() || null,
      accountType: draft.accountType,
      balance: Number(draft.balance),
      currency: draft.currency.trim().toUpperCase(),
      asOf: draft.asOf,
    };
    try {
      const { error } = account
        ? await manualFinancialAccountsApi.update({
            ...values,
            nonprofitId,
            accountId: account.id,
            expectedUpdatedAt: account.updated_at,
          })
        : await manualFinancialAccountsApi.create({
            ...values,
            nonprofitId,
            requestId: requestId.current,
          });
      if (error) {
        const message = error.message || 'The cash account could not be saved.';
        setFailure(message);
        toast.error(message);
        return;
      }
      toast.success(editing ? 'Cash account updated' : 'Cash account recorded');
      onSaved();
      onClose();
    } catch (caught) {
      const message = (caught as Error)?.message || 'The cash account could not be saved.';
      setFailure(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <GlassSheet open={open} onClose={onClose} aria-label={title} side="right">
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', padding: '1.4rem' }}>
        <div>
          <h3 className="text-primary m-0" style={{ fontSize: '1.1rem', fontWeight: 800 }}>
            {title}
          </h3>
          <p className="text-sm text-secondary m-0 mt-1">
            A balance entered by hand. It is shown as a manual figure with the date you give it,
            never as a bank feed.
          </p>
        </div>

        <TextField
          id="cash-account-name"
          label="Account name"
          value={draft.name}
          onChange={(value) => set('name', value)}
          error={errors.name}
          placeholder="Operating checking"
        />
        <TextField
          id="cash-account-institution"
          label="Institution"
          value={draft.institutionName}
          onChange={(value) => set('institutionName', value)}
          hint="Optional. The bank or holder of the funds."
        />
        <SelectField
          id="cash-account-type"
          label="Account type"
          value={draft.accountType}
          onChange={(value) => set('accountType', isCashType(value) ? value : 'checking')}
          options={TYPE_OPTIONS}
          placeholder="Checking"
        />
        <TextField
          id="cash-account-balance"
          label="Balance"
          value={draft.balance}
          onChange={(value) => set('balance', value)}
          error={errors.balance}
          inputMode="decimal"
          placeholder="0.00"
        />
        <Field
          id="cash-account-currency"
          label="Currency"
          error={errors.currency}
          hint="ISO code, such as USD or CAD."
        >
          <CurrencySelect
            id="cash-account-currency"
            aria-label="Currency"
            value={draft.currency}
            onChange={(value) => set('currency', value)}
          />
        </Field>
        <Field id="cash-account-as-of" label="Balance as of" error={errors.asOf}>
          <DatePicker
            id="cash-account-as-of"
            aria-label="Balance as of"
            value={draft.asOf}
            onChange={(value) => set('asOf', value)}
          />
        </Field>

        {failure && (
          <p
            role="alert"
            className="text-sm m-0"
            style={{ color: 'var(--ml-color-danger, #b3261e)' }}
          >
            {failure}
          </p>
        )}

        <div style={{ display: 'flex', gap: '0.6rem', marginTop: '0.2rem' }}>
          <button
            type="button"
            onClick={submit}
            disabled={submitting}
            style={{
              padding: '0.6rem 1.15rem',
              borderRadius: 999,
              border: `1px solid ${FINANCIAL_TAB_ACCENT}`,
              background: FINANCIAL_TAB_ACCENT,
              color: '#ffffff',
              fontSize: '0.85rem',
              fontWeight: 700,
              cursor: submitting ? 'progress' : 'pointer',
              opacity: submitting ? 0.7 : 1,
            }}
          >
            {submitting ? 'Saving' : editing ? 'Save correction' : 'Record it'}
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="text-secondary"
            style={{
              padding: '0.6rem 1rem',
              borderRadius: 999,
              border: '1px solid var(--ml-color-border-subtle, rgba(26,26,23,0.16))',
              background: 'transparent',
              fontSize: '0.85rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
        </div>
      </div>
    </GlassSheet>
  );
};

export default AddAccountSheet;
