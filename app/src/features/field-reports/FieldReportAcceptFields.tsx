import React, { type CSSProperties } from 'react';
import type { FieldProposal } from '@api';
import CustomSelect from '@components/ui/CustomSelect';

const FONT = "'Manrope', sans-serif";

const PILL_STYLE: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '4px',
  padding: '3px 9px',
  borderRadius: '9999px',
  fontSize: '11.5px',
  fontWeight: 600,
  background: 'rgba(146, 112, 44, 0.12)',
  color: '#1c1913',
  fontFamily: FONT,
};

const LABEL_STYLE: CSSProperties = {
  fontSize: '11px',
  fontWeight: 700,
  color: '#5f5745',
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
};

const TEXTAREA_STYLE: CSSProperties = {
  width: '100%',
  fontFamily: FONT,
  fontSize: '13px',
  color: '#1c1913',
  background: '#fdfcf8',
  border: '1px solid rgba(146, 112, 44, 0.3)',
  borderRadius: '8px',
  padding: '6px 10px',
  boxSizing: 'border-box',
};

export interface FieldReportAcceptFieldsProps {
  proposal: FieldProposal;
  direction: 'inbound' | 'outbound';
  setDirection: (next: 'inbound' | 'outbound') => void;
  qualitativeNote: string;
  setQualitativeNote: (next: string) => void;
  disabled: boolean;
}

export function FieldReportAcceptFields({
  proposal,
  direction,
  setDirection,
  qualitativeNote,
  setQualitativeNote,
  disabled,
}: FieldReportAcceptFieldsProps): JSX.Element | null {
  const mode = proposal.proposed.observationMode;
  const counted = proposal.proposed.countedItems ?? [];
  const extractedEntries = Object.entries(proposal.proposed.extractedFields ?? {});
  const personName = proposal.proposed.personDisplayName;
  const isRestricted = proposal.proposed.personRestricted === true;

  const hasExtras =
    Boolean(mode && mode !== 'outcome_text') ||
    counted.length > 0 ||
    extractedEntries.length > 0 ||
    Boolean(personName);
  if (!hasExtras) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        {mode === 'individual_observation' && (
          <span style={PILL_STYLE} data-testid="proposal-mode-badge">
            Individual observation
            {personName ? ` · ${personName}` : ''}
            {isRestricted ? ' (Confidential)' : ''}
          </span>
        )}
        {mode === 'inventory_count' && (
          <span style={PILL_STYLE} data-testid="proposal-mode-badge">
            Shipment / inventory count
          </span>
        )}
        {mode === 'program_metric' && (
          <span style={PILL_STYLE} data-testid="proposal-mode-badge">
            Photo metric count
          </span>
        )}
        {counted.map((item, idx) => (
          <span
            key={`${item.label}-${idx}`}
            style={{ ...PILL_STYLE, background: 'rgba(67, 56, 202, 0.09)' }}
            data-testid="proposal-counted-chip"
          >
            {item.count.toLocaleString('en-US')} {item.unit} · {item.label}
          </span>
        ))}
        {extractedEntries.map(([key, val]) => (
          <span key={key} style={PILL_STYLE} data-testid="proposal-extracted-field">
            {key}: {String(val)}
          </span>
        ))}
      </div>

      {mode === 'inventory_count' && (
        <div style={{ maxWidth: '220px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <label htmlFor={`inv-dir-${proposal.id}`} style={LABEL_STYLE}>
            Movement direction
          </label>
          <CustomSelect
            id={`inv-dir-${proposal.id}`}
            aria-label="Movement direction"
            value={direction}
            onChange={(e) => setDirection(e.target.value === 'outbound' ? 'outbound' : 'inbound')}
            disabled={disabled}
          >
            <option value="inbound">Received (inbound)</option>
            <option value="outbound">Distributed (outbound)</option>
          </CustomSelect>
        </div>
      )}

      {mode === 'individual_observation' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <label htmlFor={`qual-note-${proposal.id}`} style={LABEL_STYLE}>
            Draft case note (optional, saved unsigned for caseworker review)
          </label>
          <textarea
            id={`qual-note-${proposal.id}`}
            rows={2}
            style={TEXTAREA_STYLE}
            value={qualitativeNote}
            placeholder="Add or edit qualitative observation details for this participant"
            onChange={(e) => setQualitativeNote(e.target.value)}
            disabled={disabled}
          />
        </div>
      )}
    </div>
  );
}
