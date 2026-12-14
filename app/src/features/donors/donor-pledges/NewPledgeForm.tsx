import React, { useMemo, useState } from 'react';
import CustomSelect from '@components/ui/CustomSelect';
import DatePicker from '@components/ui/DatePicker';
import type { CreateDonorPledgeInput } from '@api';
import { DONOR_WORKSPACE_TOKENS as T, ON_ACCENT } from '../donorWorkspaceTokens';
import { DONORS_ACCENT } from '../donorsAccent';
import {
  FREQUENCY_LABELS,
  buildPledgeSchedule,
  formatDay,
  formatMoney,
  todayIso,
  type PledgeFrequency,
} from './pledgeModel';

interface NewPledgeFormProps {
  nonprofitId?: string;
  saving: boolean;
  onSave: (input: CreateDonorPledgeInput) => void;
  onCancel: () => void;
}

/** How many schedule lines the preview shows before it summarises the rest. */
const PREVIEW_ROWS = 6;

const FREQUENCIES: PledgeFrequency[] = ['monthly', 'quarterly', 'annually'];

const fieldStyle: React.CSSProperties = {
  padding: '0.4rem 0.55rem',
  borderRadius: '8px',
  border: `1px solid ${T.borderStrong}`,
  background: T.card,
  color: T.ink,
  fontSize: '0.8rem',
  fontWeight: 600,
  minWidth: 0,
};

const labelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.2rem',
  fontSize: '0.7rem',
  fontWeight: 800,
  color: T.muted,
  letterSpacing: '0.02em',
  textTransform: 'uppercase',
};

/**
 * The inline "new pledge" form. Five fields on one wrapped row, and the exact
 * schedule those five fields generate rendered underneath before anything is
 * saved. The lines shown here are the lines written: `createDonorPledge` takes
 * the generated array rather than the shape parameters, so the preview cannot
 * drift from what lands in the database.
 */
export function NewPledgeForm({ nonprofitId, saving, onSave, onCancel }: NewPledgeFormProps) {
  const [donorName, setDonorName] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [startDate, setStartDate] = useState(todayIso());
  const [frequency, setFrequency] = useState<PledgeFrequency>('monthly');
  const [installmentCount, setInstallmentCount] = useState('12');

  const schedule = useMemo(
    () =>
      buildPledgeSchedule({
        totalAmount: Number(totalAmount),
        installmentCount: Number(installmentCount),
        frequency,
        startDate,
      }),
    [totalAmount, installmentCount, frequency, startDate],
  );

  const ready =
    Boolean(nonprofitId) && donorName.trim().length > 0 && schedule.length > 0 && !saving;
  const shown = schedule.slice(0, PREVIEW_ROWS);

  return (
    <div
      style={{
        padding: '0.85rem 1rem',
        background: T.bgSurface,
        border: `1px solid ${T.borderSubtle}`,
        borderRadius: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.7rem',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'flex-end' }}>
        <label style={{ ...labelStyle, flex: '2 1 11rem' }}>
          Donor
          <input
            value={donorName}
            onChange={(e) => setDonorName(e.target.value)}
            placeholder="Name on the pledge"
            style={fieldStyle}
          />
        </label>
        <label style={{ ...labelStyle, flex: '1 1 7rem' }}>
          Total
          <input
            type="number"
            min="0"
            step="0.01"
            value={totalAmount}
            onChange={(e) => setTotalAmount(e.target.value)}
            placeholder="1200"
            style={fieldStyle}
          />
        </label>
        <label style={{ ...labelStyle, flex: '1 1 9rem' }}>
          First payment
          <DatePicker aria-label="First payment" value={startDate} onChange={setStartDate} />
        </label>
        <span style={{ ...labelStyle, flex: '1 1 8rem' }}>
          Frequency
          <CustomSelect
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as PledgeFrequency)}
            options={FREQUENCIES.map((option) => ({
              value: option,
              label: FREQUENCY_LABELS[option],
            }))}
            aria-label="Payment frequency"
            style={fieldStyle}
          />
        </span>
        <label style={{ ...labelStyle, flex: '0 1 6rem' }}>
          Payments
          <input
            type="number"
            min="1"
            step="1"
            value={installmentCount}
            onChange={(e) => setInstallmentCount(e.target.value)}
            style={fieldStyle}
          />
        </label>
      </div>

      {schedule.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: 800, color: T.accent }}>
            {schedule.length} payment{schedule.length === 1 ? '' : 's'} totalling{' '}
            {formatMoney(schedule.reduce((sum, line) => sum + line.amount, 0))}
          </span>
          {shown.map((line) => (
            <span
              key={line.sequenceNumber}
              style={{ fontSize: '0.74rem', fontWeight: 600, color: T.muted }}
            >
              {formatMoney(line.amount)} on {formatDay(line.dueDate)}
            </span>
          ))}
          {schedule.length > shown.length ? (
            <span style={{ fontSize: '0.72rem', fontWeight: 600, color: T.faint }}>
              plus {schedule.length - shown.length} more, through{' '}
              {formatDay(schedule[schedule.length - 1].dueDate)}
            </span>
          ) : null}
        </div>
      ) : (
        <span style={{ fontSize: '0.74rem', fontWeight: 600, color: T.faint }}>
          Enter an amount and a number of payments to see the schedule.
        </span>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <button
          type="button"
          disabled={!ready}
          onClick={() =>
            onSave({
              nonprofitId: nonprofitId ?? '',
              donorName: donorName.trim(),
              totalAmount: schedule.reduce((sum, line) => sum + line.amount, 0),
              promisedAt: todayIso(),
              installments: schedule,
            })
          }
          style={{
            padding: '0.42rem 0.9rem',
            borderRadius: '9px',
            border: 'none',
            background: DONORS_ACCENT,
            color: ON_ACCENT,
            fontSize: '0.78rem',
            fontWeight: 800,
            cursor: ready ? 'pointer' : 'not-allowed',
            opacity: ready ? 1 : 0.55,
          }}
        >
          {saving ? 'Saving' : 'Save pledge'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          style={{
            padding: '0.42rem 0.6rem',
            border: 'none',
            background: 'transparent',
            color: T.muted,
            fontSize: '0.75rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

export default NewPledgeForm;
