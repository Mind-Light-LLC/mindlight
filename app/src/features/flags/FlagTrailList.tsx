import React, { useCallback, useEffect, useState } from 'react';
import { Flag } from 'lucide-react';
import { flagsApi } from '@api';
import { GlassButton } from '@components/ui/glass';
import { SurfaceState } from '@components/ui/SurfaceState';
import { typography } from '@styles/tokens';
import {
  FLAG_TOKENS as T,
  type FlagWithTrail,
  type IncidentCounts,
  STATUS_LABELS,
  formatWhen,
  helperStyle,
  othersLine,
  pillStyle,
  rowStyle,
  severityLabel,
  shortId,
  stackStyle,
  wellStyle,
} from './flagModel';

/**
 * Your flags: the organization's flags newest first, each with its severity in
 * the reporter's words, its line, and its trail in the reporter's labels
 * (FLAG_IT_PROGRAM.md, section 5). While a fix is live, the reporter answers
 * with That fixed it or Still happening; both go through bug_report_close, the
 * list refetches, and the receipt is announced politely in the sheet. A flag on
 * an incident says how many other organizations see it, never which.
 */
type LoadState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; flags: FlagWithTrail[] };

type Receipt = { tone: 'ok' | 'failed'; text: string } | null;

/**
 * The counts line, read once per flag that joined an incident. Nothing is
 * drawn until the count is known; a failed count read hides the line rather
 * than saying "0 other organizations", which nobody measured.
 */
function useOthersLine(flagId: string, incidentId: string | null): string | null {
  const [counts, setCounts] = useState<IncidentCounts | null>(null);
  useEffect(() => {
    if (!incidentId) return undefined;
    let cancelled = false;
    void flagsApi.incidentCounts(flagId).then((res) => {
      if (!cancelled && !res.error) setCounts(res.data);
    });
    return () => {
      cancelled = true;
    };
  }, [flagId, incidentId]);
  return incidentId ? othersLine(counts) : null;
}

function FlagCard({
  item: { flag, trail },
  reporterId,
  busy,
  onAnswer,
}: {
  item: FlagWithTrail;
  reporterId: string | null;
  busy: boolean;
  onAnswer: (id: string, confirmed: boolean) => void;
}): JSX.Element {
  const others = useOthersLine(flag.id, flag.incident_id);
  // The two words answer a fix that reached the reporter, so they show while the
  // flag is live and only then; and bug_report_close refuses anyone but the
  // reporter, so a teammate reading the trail is not handed a button that refuses.
  const mayAnswer = flag.status === 'live' && !!reporterId && flag.reporter_id === reporterId;

  return (
    <article aria-label={`Flag ${shortId(flag.id)}`} style={wellStyle}>
      <div style={{ ...rowStyle, justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <span
          style={{
            ...pillStyle,
            padding: '0.15rem 0.55rem',
            fontSize: '0.72rem',
            cursor: 'default',
          }}
        >
          {severityLabel(flag.severity)}
        </span>
        <span style={helperStyle}>
          Flag {shortId(flag.id)} · {formatWhen(flag.created_at)}
        </span>
      </div>
      <p
        style={{ margin: 0, fontSize: '0.88rem', fontWeight: 600, color: T.ink, lineHeight: 1.45 }}
      >
        {flag.line}
      </p>
      {/* role="list" keeps list semantics under Safari and VoiceOver once list-style is none. */}
      <ol
        role="list"
        aria-label="Trail"
        style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: '0.3rem' }}
      >
        {trail.map((step) => (
          <li key={step.id} style={{ display: 'grid', gap: '0.1rem', fontSize: '0.78rem' }}>
            <span style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
              <span style={{ fontWeight: typography.bold, color: T.ink }}>
                {STATUS_LABELS[step.label]}
              </span>
              <span style={{ color: T.muted, whiteSpace: 'nowrap' }}>{formatWhen(step.at)}</span>
            </span>
            {step.note ? <span style={{ color: T.muted }}>{step.note}</span> : null}
          </li>
        ))}
      </ol>
      {others ? <p style={helperStyle}>{others}</p> : null}
      {mayAnswer ? (
        <div style={{ ...rowStyle, justifyContent: 'flex-end' }}>
          <GlassButton
            type="button"
            tone="clear"
            size="sm"
            disabled={busy}
            onClick={() => onAnswer(flag.id, false)}
          >
            Still happening
          </GlassButton>
          <GlassButton
            type="button"
            tone="gold"
            size="sm"
            disabled={busy}
            onClick={() => onAnswer(flag.id, true)}
          >
            That fixed it
          </GlassButton>
        </div>
      ) : null}
    </article>
  );
}

export interface FlagTrailListProps {
  nonprofitId: string | null;
  reporterId: string | null;
  onClose: () => void;
}

export function FlagTrailList({
  nonprofitId,
  reporterId,
  onClose,
}: FlagTrailListProps): JSX.Element {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [receipt, setReceipt] = useState<Receipt>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!nonprofitId) return;
    setState({ kind: 'loading' });
    const res = await flagsApi.listMyFlags(nonprofitId);
    if (res.error || !res.data) {
      setState({ kind: 'error', message: res.error?.message ?? 'Your flags could not be read.' });
      return;
    }
    setState({ kind: 'ready', flags: res.data });
  }, [nonprofitId]);
  useEffect(() => {
    void load();
  }, [load]);

  const answer = async (id: string, confirmed: boolean) => {
    setBusy(true);
    setReceipt(null);
    const res = await flagsApi.closeFlag(id, confirmed);
    setBusy(false);
    if (res.error) {
      setReceipt({ tone: 'failed', text: `That did not save. ${res.error.message}` });
      return;
    }
    setReceipt({
      tone: 'ok',
      text: confirmed ? 'Thank you. Marked as fixed.' : 'Reopened. We will look again.',
    });
    await load();
  };

  let body: React.ReactNode;
  if (!nonprofitId) {
    body = (
      <p role="status" style={{ ...helperStyle, color: T.warning }}>
        Pick an organization first
      </p>
    );
  } else if (state.kind === 'loading') {
    body = <SurfaceState state="loading" shape="rows" lines={2} label="Loading your flags" />;
  } else if (state.kind === 'error') {
    body = <SurfaceState state="error" message={state.message} retry={() => void load()} />;
  } else if (state.flags.length === 0) {
    body = (
      <SurfaceState
        state="empty"
        icon={Flag}
        title="No flags yet"
        description="Press Flag it on any page where something broke."
      />
    );
  } else {
    body = (
      <div style={{ ...stackStyle, gap: '0.75rem' }}>
        {state.flags.map((item) => (
          <FlagCard
            key={item.flag.id}
            item={item}
            reporterId={reporterId}
            busy={busy}
            onAnswer={(id, confirmed) => void answer(id, confirmed)}
          />
        ))}
      </div>
    );
  }

  return (
    <div style={stackStyle}>
      {/* The live region exists before any receipt arrives, so it is announced. */}
      <div role="status" aria-live="polite" data-testid="flag-trail-receipt">
        {receipt?.tone === 'ok' ? (
          <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: typography.bold, color: T.ink }}>
            {receipt.text}
          </p>
        ) : null}
      </div>
      {receipt?.tone === 'failed' ? (
        <p role="alert" style={{ ...helperStyle, color: T.danger }}>
          {receipt.text}
        </p>
      ) : null}
      {body}
      <div style={{ ...rowStyle, justifyContent: 'flex-end' }}>
        <GlassButton type="button" tone="clear" size="sm" onClick={onClose}>
          Close
        </GlassButton>
      </div>
    </div>
  );
}
