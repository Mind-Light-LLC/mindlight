import React, { useState, type CSSProperties } from 'react';
import { fieldProposalReviewApi, type FieldProposal } from '@api';
import { useToast } from '@components/ui/Toast';
import { FieldReportAcceptFields } from './FieldReportAcceptFields';

const FONT = "'Manrope', sans-serif";

const CARD_STYLE: CSSProperties = {
  borderRadius: '12px',
  padding: '12px 14px',
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
  fontFamily: FONT,
  background: 'rgba(146, 112, 44, 0.05)',
};

const LABEL_STYLE: CSSProperties = {
  fontSize: '11px',
  fontWeight: 700,
  color: '#5f5745',
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
};

const INPUT_STYLE: CSSProperties = {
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

const HINT_STYLE: CSSProperties = {
  fontSize: '12px',
  color: '#5f5745',
  lineHeight: 1.4,
  margin: 0,
};

const ACCEPT_BTN_STYLE: CSSProperties = {
  height: '36px',
  padding: '0 16px',
  borderRadius: '9999px',
  border: 0,
  background: '#92702c',
  color: '#fdfaf2',
  fontSize: '13px',
  fontWeight: 700,
  cursor: 'pointer',
};

const ASK_BTN_STYLE: CSSProperties = {
  height: '36px',
  padding: '0 16px',
  borderRadius: '9999px',
  border: '1px solid rgba(146, 112, 44, 0.34)',
  background: 'transparent',
  color: '#1c1913',
  fontSize: '13px',
  fontWeight: 600,
  cursor: 'pointer',
};

const CONFIDENCE_COPY: Record<FieldProposal['confidence'], string> = {
  unreviewed: 'Nothing has checked this yet',
  low: 'A number was read from the message or photo, unconfirmed',
  medium: 'Reviewed by a second person',
  high: 'Confirmed against another source',
};

export interface FieldReportCardProps {
  proposal: FieldProposal;
  nonprofitId: string;
  onDecided: () => void;
}

const formatReportDate = (raw?: string | null) => {
  if (!raw) return { month: 'RPT', day: '--' };
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return { month: 'RPT', day: '--' };
  return {
    month: d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase(),
    day: String(d.getDate()),
  };
};

const FieldReportCard = ({ proposal, nonprofitId, onDecided }: FieldReportCardProps) => {
  const toast = useToast();
  const suggested = proposal.proposed.suggestedValue;
  const mode = proposal.proposed.observationMode;

  const [metricName, setMetricName] = useState('');
  const [metricAchieved, setMetricAchieved] = useState(suggested === null ? '' : String(suggested));
  const [metricUnit, setMetricUnit] = useState(proposal.proposed.suggestedUnit ?? '');
  const [direction, setDirection] = useState<'inbound' | 'outbound'>(
    proposal.proposed.direction === 'outbound' ? 'outbound' : 'inbound',
  );
  const [qualitativeNote, setQualitativeNote] = useState(
    proposal.proposed.qualitativeObservation ?? '',
  );
  const [busy, setBusy] = useState<'accept' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const dateBadge = formatReportDate(proposal.proposed.occurredAt || proposal.created_at);

  const metricLabel =
    mode === 'inventory_count'
      ? 'Item name to log'
      : mode === 'individual_observation'
        ? 'Service or observation metric'
        : 'What does this measure?';

  const metricPlaceholder =
    mode === 'inventory_count'
      ? proposal.proposed.observedWhat || 'Produce crates'
      : mode === 'individual_observation'
        ? 'Books borrowed, pantry allotment, fluency score'
        : 'People reached';

  const accept = async () => {
    if (!metricName.trim()) {
      setError('Name the metric this report measures. It is not derived from the message.');
      return;
    }
    setBusy('accept');
    setError(null);
    const parsed =
      metricAchieved.trim() === '' ? undefined : Number(metricAchieved.replace(/,/g, ''));
    const { data, error: actionError } = await fieldProposalReviewApi.accept({
      nonprofitId,
      proposalId: proposal.id,
      metricName: metricName.trim(),
      ...(parsed === undefined ? {} : { metricAchieved: parsed }),
      ...(metricUnit.trim() === '' ? {} : { metricUnit: metricUnit.trim() }),
      ...(mode === 'inventory_count' ? { direction } : {}),
      ...(mode === 'individual_observation' ? { qualitativeNote } : {}),
    });
    setBusy(null);
    if (actionError) {
      setError(actionError.message || 'Could not record that outcome.');
      toast.error('That report was not added to the record.');
      return;
    }
    const res = (data ?? {}) as { resultKind?: string; caseNoteId?: string | null };
    if (res.resultKind === 'service_event') {
      toast.success(
        res.caseNoteId
          ? `Recorded "${metricName.trim()}" on the participant record and saved a draft case note.`
          : `Recorded "${metricName.trim()}" on the participant record.`,
      );
    } else if (res.resultKind === 'inventory_record') {
      toast.success(`Logged "${metricName.trim()}" in program inventory.`);
    } else {
      toast.success(`Added to the program record as "${metricName.trim()}".`);
    }
    onDecided();
  };

  const reject = async () => {
    setBusy('reject');
    setError(null);
    const { error: actionError } = await fieldProposalReviewApi.reject({
      nonprofitId,
      proposalId: proposal.id,
    });
    setBusy(null);
    if (actionError) {
      setError(actionError.message || 'Could not set that report aside.');
      toast.error('That report was not set aside.');
      return;
    }
    toast.success('Report set aside. Nothing was added to the record.');
    onDecided();
  };

  return (
    <article style={CARD_STYLE} data-testid="field-report-card">
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{ width: '44px', textAlign: 'center', flexShrink: 0 }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#5f5745' }}>
            {dateBadge.month}
          </div>
          <div style={{ fontSize: '18px', fontWeight: 800, lineHeight: 1, color: '#1c1913' }}>
            {dateBadge.day}
          </div>
        </div>
        <div style={{ flex: '1 1 auto', minWidth: 0 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: '8px',
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontSize: '14px', fontWeight: 600, color: '#1c1913' }}>
              {proposal.evidence.workerName || 'A team member'} reported
            </span>
            <span style={{ ...HINT_STYLE, whiteSpace: 'nowrap' }}>
              {CONFIDENCE_COPY[proposal.confidence]}
            </span>
          </div>
          <blockquote
            style={{
              margin: '2px 0 0',
              fontSize: '12.5px',
              color: '#5f5745',
              lineHeight: 1.45,
            }}
          >
            {proposal.proposed.summary}
          </blockquote>
        </div>
        <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
          <button
            type="button"
            style={ACCEPT_BTN_STYLE}
            onClick={() => void accept()}
            disabled={busy !== null}
          >
            {busy === 'accept' ? 'Adding...' : 'Accept'}
          </button>
          <button
            type="button"
            style={ASK_BTN_STYLE}
            onClick={() => void reject()}
            disabled={busy !== null}
          >
            {busy === 'reject' ? 'Setting aside...' : 'Ask more'}
          </button>
        </div>
      </div>

      {proposal.evidence.mediaUrl && (
        <img
          src={proposal.evidence.mediaUrl}
          alt="Photo sent with this field report"
          style={{ maxWidth: '100%', borderRadius: '8px' }}
        />
      )}

      <p style={HINT_STYLE}>{proposal.evidence.derivation}</p>

      <FieldReportAcceptFields
        proposal={proposal}
        direction={direction}
        setDirection={setDirection}
        qualitativeNote={qualitativeNote}
        setQualitativeNote={setQualitativeNote}
        disabled={busy !== null}
      />

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '8px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <label htmlFor={`metric-name-${proposal.id}`} style={LABEL_STYLE}>
            {metricLabel}
          </label>
          <input
            id={`metric-name-${proposal.id}`}
            style={INPUT_STYLE}
            value={metricName}
            placeholder={metricPlaceholder}
            onChange={(event) => setMetricName(event.target.value)}
            disabled={busy !== null}
            required
          />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <label htmlFor={`metric-value-${proposal.id}`} style={LABEL_STYLE}>
            Measured value
          </label>
          <input
            id={`metric-value-${proposal.id}`}
            style={INPUT_STYLE}
            value={metricAchieved}
            inputMode="numeric"
            onChange={(event) => setMetricAchieved(event.target.value)}
            disabled={busy !== null}
          />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <label htmlFor={`metric-unit-${proposal.id}`} style={LABEL_STYLE}>
            Unit
          </label>
          <input
            id={`metric-unit-${proposal.id}`}
            style={INPUT_STYLE}
            value={metricUnit}
            onChange={(event) => setMetricUnit(event.target.value)}
            disabled={busy !== null}
          />
        </div>
      </div>

      {suggested !== null && (
        <p style={HINT_STYLE}>
          Suggested from the message or photo, not confirmed. Change it if it was read wrong.
        </p>
      )}

      {error && (
        <div role="alert" style={{ ...HINT_STYLE, color: '#b91c1c' }}>
          {error}
        </div>
      )}
    </article>
  );
};

export default FieldReportCard;
