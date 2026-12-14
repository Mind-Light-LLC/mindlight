import React, { type CSSProperties, useState } from 'react';
import { flagsApi, type FlagSeverity } from '@api';
import Checkbox from '@components/ui/Checkbox';
import { GlassButton } from '@components/ui/glass';
import { typography } from '@styles/tokens';
import type { FlagEvidence } from './evidence';
import { FlagEvidenceBlock, FlagSeverityPicker } from './FlagFormFields';
import { openFlagTrail } from './FlagTrailPane';
import {
  FLAG_TOKENS as T,
  LINE_MAX,
  fieldStyle,
  helperStyle,
  labelStyle,
  rowStyle,
  shortId,
  stackStyle,
} from './flagModel';

/**
 * One line, one word for how bad it is, the evidence shown before send. Four
 * states: idle, sending, sent (the receipt, announced politely), failed (a
 * plain retry line; the words stay). Nothing is written before Send it. The
 * receipt carries the first door into Your flags: a text link beside Close.
 * Opening the trail closes this sheet, so the receipt does not stay behind
 * the list.
 */
export interface FlagItFormProps {
  nonprofitId: string | null;
  reporterId: string | null;
  evidence: FlagEvidence;
  initialLine?: string;
  initialSeverity?: FlagSeverity;
  onCancel: () => void;
}

type SendState = { kind: 'idle' | 'sending' | 'failed' } | { kind: 'sent'; id: string };

/** The house shape for a link that is a button: no chrome, the accent, underlined. */
const linkStyle: CSSProperties = {
  background: 'none',
  border: 'none',
  padding: 0,
  font: 'inherit',
  fontSize: '0.8rem',
  fontWeight: 600,
  color: T.accent,
  cursor: 'pointer',
  textDecoration: 'underline',
};

export function FlagItForm({
  nonprofitId,
  reporterId,
  evidence,
  initialLine,
  initialSeverity,
  onCancel,
}: FlagItFormProps): JSX.Element {
  const [line, setLine] = useState((initialLine ?? '').slice(0, LINE_MAX));
  const [severity, setSeverity] = useState<FlagSeverity | null>(initialSeverity ?? null);
  const [credit, setCredit] = useState(false);
  const [state, setState] = useState<SendState>({ kind: 'idle' });

  const canSend =
    line.trim().length > 0 &&
    !!severity &&
    !!nonprofitId &&
    !!reporterId &&
    state.kind !== 'sending';

  const send = async () => {
    if (!canSend || !nonprofitId || !reporterId || !severity) return;
    setState({ kind: 'sending' });
    const res = await flagsApi.createFlag({
      nonprofitId,
      reporterId,
      severity,
      line,
      evidence,
      creditOptIn: credit,
    });
    setState(res.error || !res.data ? { kind: 'failed' } : { kind: 'sent', id: res.data.id });
  };

  return (
    <>
      {/* The live region exists before the receipt arrives, so it is announced. */}
      <div role="status" aria-live="polite" data-testid="flag-receipt">
        {state.kind === 'sent' ? (
          <div style={{ ...stackStyle, gap: '0.6rem' }}>
            <p
              style={{ margin: 0, fontSize: '0.95rem', fontWeight: typography.bold, color: T.ink }}
            >
              Received. We will write to you at each step.
            </p>
            <p style={helperStyle}>Flag {shortId(state.id)}</p>
            <div style={{ ...rowStyle, gap: '0.9rem', justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => openFlagTrail()} style={linkStyle}>
                Your flags
              </button>
              <GlassButton type="button" tone="clear" size="sm" onClick={onCancel}>
                Close
              </GlassButton>
            </div>
          </div>
        ) : null}
      </div>

      {state.kind !== 'sent' ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
          style={stackStyle}
        >
          <div>
            <label htmlFor="flag-line" style={labelStyle}>
              What happened?
            </label>
            <textarea
              id="flag-line"
              required
              rows={4}
              maxLength={LINE_MAX}
              value={line}
              onChange={(event) => setLine(event.target.value)}
              aria-describedby="flag-line-count"
              placeholder="One line in your own words."
              style={fieldStyle}
            />
            <p id="flag-line-count" style={{ ...helperStyle, marginTop: '0.25rem' }}>
              {line.length} / {LINE_MAX}
            </p>
          </div>

          <FlagSeverityPicker value={severity} onChange={setSeverity} />
          <FlagEvidenceBlock evidence={evidence} />

          <div style={rowStyle}>
            <Checkbox
              id="flag-credit"
              checked={credit}
              onChange={(e) => setCredit(e.target.checked)}
            />
            <label
              htmlFor="flag-credit"
              style={{ fontSize: '0.8rem', fontWeight: 600, color: T.ink }}
            >
              Credit me on the changelog
            </label>
          </div>

          {nonprofitId ? null : (
            <p role="status" style={{ ...helperStyle, color: T.warning }}>
              Pick an organization first
            </p>
          )}
          {state.kind === 'failed' ? (
            <p role="alert" style={{ ...helperStyle, color: T.danger }}>
              That did not send. Your words are still here. Try again.
            </p>
          ) : null}

          <div style={{ ...rowStyle, justifyContent: 'flex-end' }}>
            <GlassButton type="button" tone="clear" size="sm" onClick={onCancel}>
              Cancel
            </GlassButton>
            <GlassButton type="submit" tone="gold" size="sm" disabled={!canSend}>
              {state.kind === 'sending' ? 'Sending' : 'Send it'}
            </GlassButton>
          </div>
        </form>
      ) : null}
    </>
  );
}
