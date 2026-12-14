import React from 'react';
import { DollarSign } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';
import { inputStyle, labelStyle } from '../../../components/formSurfaceStyles';
import {
  FINANCIAL_NEUTRAL_SURFACE,
  FINANCIAL_TAB_ACCENT,
} from '../../../theme/financialGlassTheme';
import { ALLOCATION_BASIS_OPTIONS } from './allocationBasisModel';
import {
  defaultFrequencyForCategory,
  ordinal,
  OVERHEAD_CATEGORIES,
  OVERHEAD_FREQUENCIES,
  parseRecurringMetadata,
  type OverheadFrequencyId,
  type RecurringExpenseRecord,
  type VendorOption,
} from './helpers';

export interface ExpenseFormState {
  name: string;
  amount: string;
  frequency: OverheadFrequencyId;
  dueDay: string;
  provider: string;
  quote: string;
  notes: string;
  category: string;
  allocation_basis: string;
}

export function buildInitialExpenseForm(
  initialExpense: RecurringExpenseRecord | null | undefined,
  fallbackCategory: string,
): ExpenseFormState {
  if (!initialExpense) {
    return {
      name: '',
      amount: '',
      frequency: defaultFrequencyForCategory(fallbackCategory),
      dueDay: '1',
      provider: '',
      quote: '',
      notes: '',
      category: fallbackCategory,
      allocation_basis: '',
    };
  }
  const meta = parseRecurringMetadata(initialExpense);
  const cat = initialExpense.category || fallbackCategory;
  const freq =
    (initialExpense.frequency as OverheadFrequencyId) || defaultFrequencyForCategory(cat);
  const dollars = (Number(initialExpense.amount) || 0) / 100;
  return {
    name: initialExpense.name || '',
    amount: dollars > 0 ? String(dollars) : '',
    frequency: freq,
    dueDay: String(initialExpense.due_day || 1),
    provider: meta.provider || '',
    quote: meta.quote || '',
    notes: meta.notes || '',
    category: cat,
    allocation_basis: initialExpense.allocation_basis || '',
  };
}

export interface AddExpenseFormFieldsProps {
  form: ExpenseFormState;
  setForm: React.Dispatch<React.SetStateAction<ExpenseFormState>>;
  setCategory: (next: string) => void;
  vendorOptions: readonly VendorOption[];
  providerListId: string;
}

export const AddExpenseFormFields = ({
  form,
  setForm,
  setCategory,
  vendorOptions,
  providerListId,
}: AddExpenseFormFieldsProps) => (
  <div
    style={{
      padding: '1.35rem 1.85rem',
      display: 'flex',
      flexDirection: 'column',
      gap: '1.05rem',
    }}
  >
    <div>
      <label style={labelStyle}>Expense Name *</label>
      <input
        aria-label="Expense Name"
        value={form.name}
        onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
        placeholder={
          form.category === 'payroll'
            ? 'e.g. ADP biweekly payroll'
            : 'e.g. Facility Utilities Pool'
        }
        style={inputStyle}
      />
    </div>

    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
      <div>
        <label style={labelStyle}>Provider / Vendor</label>
        <input
          aria-label="Provider or vendor"
          list={vendorOptions.length > 0 ? providerListId : undefined}
          value={form.provider}
          onChange={(e) => setForm((p) => ({ ...p, provider: e.target.value }))}
          placeholder="e.g. LADWP & SoCalGas"
          style={inputStyle}
        />
        {vendorOptions.length > 0 ? (
          <datalist id={providerListId}>
            {vendorOptions.map((vendor) => (
              <option key={vendor.id} value={vendor.name} />
            ))}
          </datalist>
        ) : null}
      </div>
      <div>
        <label style={labelStyle}>Provider Quote / Contract</label>
        <input
          aria-label="Provider quote or contract"
          value={form.quote}
          onChange={(e) => setForm((p) => ({ ...p, quote: e.target.value }))}
          placeholder="e.g. Quote #Q-2026 or 3-yr lease"
          style={inputStyle}
        />
      </div>
    </div>

    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
      <div>
        <label style={labelStyle}>Amount per period *</label>
        <div style={{ position: 'relative' }}>
          <DollarSign
            size={14}
            color="var(--ml-color-text-muted)"
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
            }}
          />
          <input
            aria-label="Amount per period"
            value={form.amount}
            onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
            placeholder="2,500.00"
            type="number"
            step="0.01"
            style={{ ...inputStyle, paddingLeft: '2rem' }}
          />
        </div>
      </div>
      <div>
        <label style={labelStyle}>Schedule</label>
        <CustomSelect
          aria-label="Schedule"
          value={form.frequency}
          onChange={(e) =>
            setForm((p) => ({
              ...p,
              frequency: e.target.value as OverheadFrequencyId,
            }))
          }
          style={{ ...inputStyle }}
        >
          {OVERHEAD_FREQUENCIES.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </CustomSelect>
      </div>
    </div>

    <div>
      <label style={labelStyle}>Due day of month</label>
      <CustomSelect
        aria-label="Due day of month"
        value={form.dueDay}
        onChange={(e) => setForm((p) => ({ ...p, dueDay: e.target.value }))}
        style={{ ...inputStyle }}
      >
        {[...Array(28)].map((_, i) => (
          <option key={i + 1} value={String(i + 1)}>
            {ordinal(i + 1)}
          </option>
        ))}
      </CustomSelect>
    </div>

    <div>
      <label style={labelStyle}>Category</label>
      <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
        {OVERHEAD_CATEGORIES.map((cat) => {
          const selected = form.category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              style={{
                padding: '0.42rem 0.8rem',
                borderRadius: 10,
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
                border: selected
                  ? `1.5px solid ${FINANCIAL_TAB_ACCENT}`
                  : '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.08))',
                background: selected
                  ? 'rgba(34, 197, 94, 0.12)'
                  : FINANCIAL_NEUTRAL_SURFACE.background,
                color: selected
                  ? 'var(--ml-color-text-primary)'
                  : 'var(--ml-color-text-muted)',
              }}
            >
              {`${cat.emoji} ${cat.label}`}
            </button>
          );
        })}
      </div>
    </div>

    <div>
      <label style={labelStyle}>Allocation basis</label>
      <CustomSelect
        value={form.allocation_basis}
        onChange={(e) => setForm((p) => ({ ...p, allocation_basis: e.target.value }))}
        style={{ ...inputStyle }}
        aria-label="Allocation basis"
      >
        <option value="">None yet</option>
        {ALLOCATION_BASIS_OPTIONS.map((b) => (
          <option key={b.id} value={b.id}>
            {b.label}
          </option>
        ))}
      </CustomSelect>
    </div>

    <div>
      <label style={labelStyle}>Notes</label>
      <input
        aria-label="Notes"
        value={form.notes}
        onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
        placeholder="Account reference, auto-pay memo, etc."
        style={inputStyle}
      />
    </div>
  </div>
);
