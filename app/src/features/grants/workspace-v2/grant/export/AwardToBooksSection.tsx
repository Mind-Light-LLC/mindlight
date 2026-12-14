import React, { useState } from 'react';
import {
  grantAuditEventsApi,
  recordGrantAwardRpc,
  type GrantAwardRestriction,
  type RecordGrantAwardReceipt,
} from '@api';
import CustomSelect from '@components/ui/CustomSelect';
import DatePicker from '@components/ui/DatePicker';
import { GRANT_WORKSPACE_TOKENS as T, URGENT } from '../../grantWorkspaceTokens';

export interface AwardToBooksSectionProps {
  applicationId: string;
  nonprofitId: string | null;
  title: string;
  onAwardRecorded?: (receipt: RecordGrantAwardReceipt) => void;
}

const RESTRICTION_OPTIONS: ReadonlyArray<{ value: GrantAwardRestriction; label: string }> = [
  { value: 'program_restricted', label: 'Program Restricted' },
  { value: 'time_restricted', label: 'Time Restricted' },
  { value: 'unrestricted', label: 'Unrestricted' },
];

const fieldStyle: React.CSSProperties = {
  background: T.card,
  color: T.ink,
  border: `1px solid ${T.borderStrong}`,
  borderRadius: 8,
  padding: '6px 10px',
  fontSize: 13,
  fontFamily: T.font,
};

const labelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 3,
  fontSize: 12,
  color: T.muted,
};

const formatUsd = (amount: number): string =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);

const restrictionLabel = (r: GrantAwardRestriction): string =>
  RESTRICTION_OPTIONS.find((o) => o.value === r)?.label ?? 'Program Restricted';

const AwardToBooksSection: React.FC<AwardToBooksSectionProps> = ({
  applicationId,
  nonprofitId,
  title,
  onAwardRecorded,
}) => {
  const [amountInput, setAmountInput] = useState('');
  const [restriction, setRestriction] = useState<GrantAwardRestriction>('program_restricted');
  const [dates, setDates] = useState({ award: '', start: '', end: '', reportDue: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<RecordGrantAwardReceipt | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!nonprofitId) {
      setError('Select an organization before recording an award to the books.');
      return;
    }
    const parsedAmount = Number(amountInput.replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a positive award amount in USD.');
      return;
    }
    if (dates.start && dates.end && dates.end < dates.start) {
      setError('Project period end date must be on or after the start date.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await recordGrantAwardRpc({
        nonprofitId,
        applicationId,
        title,
        grantName: title,
        amountAwarded: parsedAmount,
        restriction,
        awardDate: dates.award.trim() || null,
        projectPeriodStart: dates.start.trim() || null,
        projectPeriodEnd: dates.end.trim() || null,
        reportDueDate: dates.reportDue.trim() || null,
      });
      if (!res || res.error || !res.data) {
        setError(`Could not record grant award: ${res?.error?.message ?? 'Award failed.'}`);
        return;
      }
      setReceipt(res.data);
      onAwardRecorded?.(res.data);
      if (typeof grantAuditEventsApi?.recordEvent === 'function') {
        await grantAuditEventsApi
          .recordEvent({
            application_id: applicationId,
            nonprofit_id: nonprofitId,
            event_type: 'export',
            summary: `Recorded ${formatUsd(res.data.transaction.amount)} grant award (${restrictionLabel(restriction)}) to the books.`,
            detail: {
              fundId: res.data.fund.id,
              transactionId: res.data.transaction.id,
              restriction,
            },
          })
          .catch((auditErr) =>
            console.warn('Award audit emit failed (ledger write kept):', auditErr),
          );
      }
    } catch (err: unknown) {
      setError(
        `Could not record grant award: ${err instanceof Error ? err.message : 'Unexpected error.'}`,
      );
    } finally {
      setSaving(false);
    }
  };

  const dateInputs: ReadonlyArray<readonly [keyof typeof dates, string, string]> = [
    ['award', 'Award date', 'Award date'],
    ['start', 'Project start (optional)', 'Project period start'],
    ['end', 'Project end (optional)', 'Project period end'],
    ['reportDue', 'Report due date (optional)', 'Compliance report due date'],
  ];

  return (
    <section
      aria-label="Record award to the books"
      data-testid="award-to-books-section"
      style={{ border: `1px solid ${T.borderSubtle}`, borderRadius: 12, padding: '14px 16px' }}
    >
      <h4 style={{ color: T.ink, fontSize: 14, fontWeight: 600, margin: 0 }}>
        Record award to the books
      </h4>
      <p style={{ color: T.muted, fontSize: 12.5, margin: '4px 0 10px' }}>
        Books approved grant revenue, opens or updates the fund, and schedules compliance
        obligations atomically.
      </p>
      {nonprofitId ? (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: 9,
          }}
        >
          <label style={labelStyle}>
            <span>Award amount (USD)</span>
            <input
              type="number"
              min="1"
              step="0.01"
              aria-label="Award amount"
              placeholder="75000"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              disabled={saving}
              style={fieldStyle}
            />
          </label>
          <label style={labelStyle}>
            <span>Restriction</span>
            <CustomSelect
              aria-label="Award restriction"
              value={restriction}
              disabled={saving}
              onChange={(e) => setRestriction(e.target.value as GrantAwardRestriction)}
              options={RESTRICTION_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
              style={fieldStyle}
            />
          </label>
          {dateInputs.map(([key, caption, aria]) => (
            <label key={key} style={labelStyle}>
              <span>{caption}</span>
              <DatePicker
                aria-label={aria}
                value={dates[key]}
                onChange={(val) => setDates((prev) => ({ ...prev, [key]: val }))}
                disabled={saving}
              />
            </label>
          ))}
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="submit"
              data-testid="record-award-to-books-btn"
              disabled={saving}
              style={{
                ...fieldStyle,
                background: T.goldSoft,
                color: T.gold,
                borderColor: T.gold,
                fontWeight: 600,
              }}
            >
              {saving ? 'Recording award...' : 'Record award to books'}
            </button>
          </div>
        </form>
      ) : (
        <p style={{ color: T.muted, fontSize: '0.78rem', margin: 0 }}>
          Select an organization before recording an award to the books.
        </p>
      )}
      {error && (
        <p role="alert" style={{ color: URGENT, fontSize: '0.78rem', fontWeight: 600, margin: 0 }}>
          {error}
        </p>
      )}
      {receipt && (
        <p
          role="status"
          data-testid="award-to-books-receipt"
          style={{ color: T.ink, fontSize: '0.78rem', margin: 0 }}
        >
          Booked {formatUsd(receipt.transaction.amount)} grant revenue into fund{' '}
          <strong>{receipt.fund.name}</strong> ({restrictionLabel(restriction)})
          {receipt.milestones[0]
            ? ` and scheduled obligation "${receipt.milestones[0].title}"${receipt.milestones[0].due_date ? ` due ${receipt.milestones[0].due_date}` : ''}`
            : ''}
          .
        </p>
      )}
    </section>
  );
};

export default AwardToBooksSection;
