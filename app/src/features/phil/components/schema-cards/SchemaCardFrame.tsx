/**
 * Accessible region shell, provenance citation strip, error/empty states, and
 * governed human-review footer for Phil composable schema cards.
 *
 * Uses declared `--ml-*` CSS custom properties and `@styles/accentGlass` only;
 * zero `.css` files, zero raw hex literals, zero direct mutations, zero `any`.
 */

import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { neutralGlass } from '@styles/accentGlass';
import type { PhilCard } from '@/types/philEnvelope';
import type { TaskActionV1 } from '../../lam';
import { mapPhilCitationsToSourceCitations } from '../../runtime/assistant-session/mapEnvelopeHelpers';
import { splitCardActions, type CardNavAffordance } from '../philCardActions';
import {
  archetypeDisplayLabel,
  roomAccentPalette,
  roomDisplayLabel,
  type PhilSchemaCardModel,
} from './schemaCardTypes';

export interface SchemaCardFrameProps {
  model: PhilSchemaCardModel;
  testId: string;
  error?: string | null;
  emptyMessage?: string | null;
  confirmLabel?: string | null;
  submittedLabel?: string | null;
  pendingLabel?: string | null;
  allowConfirm?: boolean;
  onConfirm?: () => void | Promise<void>;
  onNavigate?: (action: TaskActionV1, card: PhilCard) => void | Promise<void>;
  onActivateCitation?: (citationId: string) => void;
  children?: React.ReactNode;
}

const frameStyle: React.CSSProperties = {
  marginTop: '0.6rem',
  borderRadius: 16,
  border: '1px solid var(--ml-color-border-subtle)',
  background: String(neutralGlass().background),
  boxShadow: 'var(--ml-shadow-soft)',
  overflow: 'hidden',
};

const headerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  gap: '0.6rem',
  padding: '0.85rem 1rem 0.45rem',
};

const badgeStyle: React.CSSProperties = {
  fontSize: '0.64rem',
  fontWeight: 800,
  letterSpacing: '0.07em',
  textTransform: 'uppercase',
  borderRadius: 999,
  padding: '0.15rem 0.5rem',
};

const summaryStyle: React.CSSProperties = {
  padding: '0 1rem 0.55rem',
  fontSize: '0.83rem',
  lineHeight: 1.5,
  color: 'var(--ml-color-text-muted)',
};

const hintStyle: React.CSSProperties = {
  margin: '0 1rem 0.55rem',
  padding: '0.35rem 0.6rem',
  borderRadius: 8,
  color: 'var(--ml-color-text-primary)',
  fontSize: '0.75rem',
  fontWeight: 600,
};

const errorStyle: React.CSSProperties = {
  margin: '0 1rem 0.65rem',
  padding: '0.5rem 0.65rem',
  borderRadius: 8,
  border: '1px solid var(--ml-color-danger)',
  color: 'var(--ml-color-danger-ink)',
  fontSize: '0.78rem',
};

const statusStyle: React.CSSProperties = {
  margin: '0 1rem 0.65rem',
  padding: '0.45rem 0.65rem',
  borderRadius: 8,
  color: 'var(--ml-color-text-primary)',
  fontSize: '0.78rem',
  fontWeight: 600,
};

const footerStyle: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '0.45rem',
  padding: '0.55rem 1rem 0.85rem',
  borderTop: '1px solid var(--ml-color-border-subtle)',
};

export function SchemaCardFrame({
  model,
  testId,
  error,
  emptyMessage,
  confirmLabel,
  submittedLabel = 'Proposal submitted for approval',
  pendingLabel = 'Submitting...',
  allowConfirm = true,
  onConfirm,
  onNavigate,
  onActivateCitation,
  children,
}: SchemaCardFrameProps) {
  const [submitState, setSubmitState] = React.useState<'idle' | 'submitting' | 'submitted'>('idle');
  const [runtimeError, setRuntimeError] = React.useState<string | null>(null);
  React.useEffect(() => {
    setSubmitState('idle');
    setRuntimeError(null);
  }, [model.id]);

  const { navigations } = splitCardActions(model.actions);
  const citations = mapPhilCitationsToSourceCitations(model.citations);
  const archLabel = archetypeDisplayLabel(model.archetype);
  const roomLabel = model.room ? roomDisplayLabel(model.room) : null;
  const regionLabel = roomLabel
    ? `${roomLabel} ${archLabel}: ${model.title}`
    : `${archLabel}: ${model.title}`;
  const confirmDisabled =
    !allowConfirm || !onConfirm || Boolean(error) || submitState === 'submitting';
  const showFooter = navigations.length > 0 || Boolean(confirmLabel);
  const handleNav = onNavigate
    ? (nav: CardNavAffordance) => void onNavigate(nav.action, model.rawCard)
    : undefined;
  const activeError = error || runtimeError;
  const accent = roomAccentPalette(model.room);

  const handleConfirm = () => {
    if (!onConfirm) return;
    setRuntimeError(null);
    try {
      const res = onConfirm();
      if (res && typeof (res as PromiseLike<unknown>).then === 'function') {
        setSubmitState('submitting');
        void (res as Promise<void>).then(
          () => setSubmitState('submitted'),
          (err: unknown) => {
            setSubmitState('idle');
            setRuntimeError(
              err instanceof Error && err.message ? err.message : 'Unable to apply this proposal.',
            );
          },
        );
      } else {
        setSubmitState('submitted');
      }
    } catch (err: unknown) {
      setSubmitState('idle');
      setRuntimeError(
        err instanceof Error && err.message ? err.message : 'Unable to apply this proposal.',
      );
    }
  };

  return (
    <section
      role="region"
      aria-label={regionLabel}
      style={{
        ...frameStyle,
        border: `1px solid ${accent.border}`,
        borderTop: `3px solid ${accent.accent}`,
      }}
      data-testid={testId}
      data-schema-archetype={model.archetype}
      data-schema-room={model.room ?? undefined}
    >
      <header style={headerStyle}>
        <span
          style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--ml-color-text-primary)' }}
        >
          {model.title}
        </span>
        <span
          style={{ ...badgeStyle, color: accent.accent, background: accent.soft }}
          data-testid="schema-card-badge"
        >
          {roomLabel ? `${roomLabel} · ${archLabel}` : archLabel}
        </span>
      </header>
      {model.summary ? <div style={summaryStyle}>{model.summary}</div> : null}
      {model.approvalHint ? (
        <div
          style={{
            ...hintStyle,
            background: accent.soft,
            border: `1px solid ${accent.border}`,
          }}
          data-testid="schema-card-approval-hint"
        >
          {model.approvalHint}
        </div>
      ) : null}
      {activeError ? (
        <div role="alert" data-testid="schema-card-error" style={errorStyle}>
          {activeError}
        </div>
      ) : null}
      {!activeError && (submitState === 'submitting' || submitState === 'submitted') ? (
        <div
          role="status"
          data-testid="schema-card-status"
          style={{
            ...statusStyle,
            background: accent.soft,
            border: `1px solid ${accent.border}`,
          }}
        >
          {submitState === 'submitting' ? pendingLabel : submittedLabel}
        </div>
      ) : null}
      {error ? null : emptyMessage ? (
        <div
          data-testid="schema-card-empty"
          style={{
            padding: '0.2rem 1rem 0.7rem',
            fontSize: '0.8rem',
            color: 'var(--ml-color-text-muted)',
          }}
        >
          {emptyMessage}
        </div>
      ) : (
        <div style={{ padding: '0 1rem 0.65rem' }}>{children}</div>
      )}
      {citations.length > 0 ? (
        <div
          style={{ padding: '0 1rem 0.7rem', display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}
          data-testid="schema-card-citations"
        >
          {citations.map((cit) => (
            <span key={cit.citationId} data-testid="phil-citation-pill">
              <button
                type="button"
                disabled={!onActivateCitation}
                onClick={() => onActivateCitation?.(cit.citationId)}
                style={{
                  fontSize: '0.73rem',
                  fontWeight: 600,
                  padding: '0.18rem 0.52rem',
                  borderRadius: 999,
                  border: '1px solid var(--ml-color-border-subtle)',
                  background: 'transparent',
                  color: 'var(--ml-color-text-muted)',
                  cursor: onActivateCitation ? 'pointer' : 'default',
                }}
              >
                {cit.label}
              </button>
            </span>
          ))}
        </div>
      ) : null}
      {showFooter ? (
        <footer style={footerStyle}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            {navigations.map((nav) => (
              <button
                key={nav.key}
                type="button"
                data-testid="phil-card-nav"
                data-nav-target={nav.target}
                disabled={!handleNav}
                onClick={() => handleNav?.(nav)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  fontSize: '0.8rem',
                  fontWeight: 650,
                  padding: '0.4rem 0.7rem',
                  borderRadius: 9,
                  border: '1px solid var(--ml-color-border-strong)',
                  background: 'transparent',
                  color: handleNav ? 'var(--ml-color-text-primary)' : 'var(--ml-color-text-muted)',
                  cursor: handleNav ? 'pointer' : 'not-allowed',
                }}
              >
                <span>{nav.label}</span>
                <ArrowUpRight size={13} aria-hidden />
              </button>
            ))}
          </div>
          {confirmLabel ? (
            <button
              type="button"
              data-testid="schema-card-confirm"
              disabled={confirmDisabled}
              onClick={handleConfirm}
              style={{
                marginLeft: 'auto',
                fontSize: '0.8rem',
                fontWeight: 700,
                padding: '0.42rem 0.85rem',
                borderRadius: 9,
                border: `1px solid ${accent.border}`,
                background: accent.soft,
                color: confirmDisabled
                  ? 'var(--ml-color-text-muted)'
                  : 'var(--ml-color-text-primary)',
                cursor: confirmDisabled ? 'not-allowed' : 'pointer',
              }}
            >
              {confirmLabel}
            </button>
          ) : null}
        </footer>
      ) : null}
    </section>
  );
}
