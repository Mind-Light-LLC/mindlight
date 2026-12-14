import React, { useCallback, useEffect, useState } from 'react';
import { coordinationLoopsApi, volunteerEnquiryApi, type VolunteerEnquiryRow } from '@api';

import LoopReceiptView from './LoopReceiptView';

const FONT = "'Manrope', sans-serif";
const ACCENT = 'var(--ml-color-accent-gold)';

const ROW: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.4rem',
  padding: '0.7rem 0',
  borderBottom: '1px solid var(--border-color, rgba(128,128,128,0.15))',
  fontFamily: FONT,
  fontSize: '0.9rem',
};

const BUTTON: React.CSSProperties = {
  fontFamily: FONT,
  fontWeight: 700,
  fontSize: '0.8rem',
  padding: '0.35rem 0.8rem',
  borderRadius: '999px',
  border: `1px solid ${ACCENT}`,
  background: 'transparent',
  color: ACCENT,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

const QUIET: React.CSSProperties = {
  ...BUTTON,
  border: '1px solid rgba(128,128,128,0.4)',
  color: 'inherit',
};

const STATUS_LABEL: Record<VolunteerEnquiryRow['status'], string> = {
  pending: 'waiting on you',
  confirming: 'confirmation staged, awaiting approval',
  confirmed: 'confirmed',
  declined: 'declined',
};

function when(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export interface EnquiriesPanelProps {
  nonprofitId: string;
  /** Called after a confirmation is staged so the approval queue can refresh. */
  onStaged: () => void;
}

/**
 * Volunteer enquiries: what strangers asked on /volunteer/:org, and the
 * organization's decision on each (coordination loop step 4,
 * docs/product/COORDINATION_LOOP.md). Confirm stages a grounded confirmation
 * into the approval queue below for a named human to send; decline records a
 * refusal and sends nothing. Both go through the volunteer-enquiry door, which
 * re-derives authority from the JWT. Every enquiry can open its receipt.
 */
const EnquiriesPanel = ({ nonprofitId, onStaged }: EnquiriesPanelProps) => {
  const [rows, setRows] = useState<VolunteerEnquiryRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [receiptFor, setReceiptFor] = useState<{ enquiryId: string; loopId: string } | null>(null);

  const refresh = useCallback(async () => {
    const { data, error: loadError } = await volunteerEnquiryApi.list(nonprofitId);
    if (loadError) {
      setError('Could not load volunteer enquiries.');
      setRows([]);
      return;
    }
    setError(null);
    setRows(data ?? []);
  }, [nonprofitId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const decide = async (row: VolunteerEnquiryRow, decision: 'confirm' | 'decline') => {
    setBusyId(row.id);
    setError(null);
    const { error: decideError } =
      decision === 'confirm'
        ? await volunteerEnquiryApi.confirm({ nonprofitId, enquiryId: row.id })
        : await volunteerEnquiryApi.decline({ nonprofitId, enquiryId: row.id });
    setBusyId(null);
    if (decideError) {
      setError(decideError.message || 'Could not record that decision.');
      return;
    }
    await refresh();
    if (decision === 'confirm') onStaged();
  };

  const openReceipt = async (row: VolunteerEnquiryRow) => {
    const { data } = await coordinationLoopsApi.forProposal(nonprofitId, row.id);
    if (!data) {
      setError('No loop was recorded for this enquiry.');
      return;
    }
    setReceiptFor({ enquiryId: row.id, loopId: data.id });
  };

  if (rows === null) return null;
  if (rows.length === 0) return null;

  const pending = rows.filter((row) => row.status === 'pending');
  const decided = rows.filter((row) => row.status !== 'pending');

  const renderRow = (row: VolunteerEnquiryRow) => (
    <div key={row.id} style={ROW} data-testid={`enquiry-${row.id}`}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
        <span style={{ color: 'var(--text-primary, #1a1a1a)' }}>
          <strong>{row.name}</strong> asked about {row.opportunity_snapshot?.title ?? 'a posting'}{' '}
          on {when(row.created_at)}
          {row.status !== 'pending' ? ` · ${STATUS_LABEL[row.status]}` : ''}
        </span>
        <div style={{ display: 'flex', gap: '0.4rem' }}>
          {row.status === 'pending' && (
            <>
              <button
                type="button"
                style={BUTTON}
                disabled={busyId !== null}
                onClick={() => void decide(row, 'confirm')}
              >
                {busyId === row.id ? 'Working...' : 'Confirm'}
              </button>
              <button
                type="button"
                style={QUIET}
                disabled={busyId !== null}
                onClick={() => void decide(row, 'decline')}
              >
                Decline
              </button>
            </>
          )}
          <button type="button" style={QUIET} onClick={() => void openReceipt(row)}>
            Receipt
          </button>
        </div>
      </div>
      {row.note && (
        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary, #666)' }}>
          {row.note}
        </p>
      )}
      <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary, #666)' }}>{row.email}</span>
      {receiptFor?.enquiryId === row.id && (
        <LoopReceiptView loopId={receiptFor.loopId} onClose={() => setReceiptFor(null)} />
      )}
    </div>
  );

  return (
    <section style={{ fontFamily: FONT, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-primary, #1a1a1a)' }}>
        Volunteer enquiries
      </h3>
      {error && (
        <div role="alert" style={{ color: 'var(--text-danger, #b91c1c)', fontSize: '0.85rem' }}>
          {error}
        </div>
      )}
      {pending.length === 0 && (
        <p style={{ margin: 0, color: 'var(--text-secondary, #666)', fontSize: '0.9rem' }}>
          Nothing is waiting on you.
        </p>
      )}
      {pending.map(renderRow)}
      {decided.length > 0 && (
        <details>
          <summary style={{ cursor: 'pointer', fontSize: '0.85rem' }}>
            Decided ({decided.length})
          </summary>
          {decided.map(renderRow)}
        </details>
      )}
    </section>
  );
};

export default EnquiriesPanel;
