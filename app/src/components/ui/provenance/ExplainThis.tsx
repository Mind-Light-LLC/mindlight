import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Info, AlertTriangle, ExternalLink } from 'lucide-react';
import { colors, typography } from '@styles/tokens';
import {
  isBlocked,
  type FigureProvenance,
  type ProvenanceGapSeverity,
} from '@lib/provenance/types';
import FormulaNotation from './FormulaNotation';

/**
 * "Where does this number come from?" attached to a figure.
 *
 * Deliberately a real <button> that opens a labelled dialog rather than a hover
 * tooltip: this is the content a director needs when they are challenged on a
 * figure in a board meeting, so it has to be reachable by keyboard, readable by
 * a screen reader, and it must not vanish when the pointer moves.
 *
 * It is a labelled `role="dialog"` but NOT a modal: no scrim, no aria-modal,
 * it closes on an outside click, and the page behind it stays live. A focus
 * trap and a scroll lock would break the inline reading flow it exists for.
 */
// dialog-contract: exempt -- 2026-09-02 D1.1a: anchored non-modal popover (no scrim, outside click closes); the Modal contract's trap and scroll lock do not apply

export interface ExplainThisProps {
  provenance: FigureProvenance;
  /** Accent of the workspace this figure lives in. */
  accent?: string;
  /** Where the panel opens relative to the trigger. */
  align?: 'left' | 'right';
}

const SEVERITY_COLOR: Record<ProvenanceGapSeverity, string> = {
  blocking: colors.error,
  material: colors.warningDark,
  context: colors.textTertiary,
};

const SEVERITY_LABEL: Record<ProvenanceGapSeverity, string> = {
  blocking: 'Cannot answer yet',
  material: 'Changes the number',
  context: 'Worth knowing',
};

const KIND_LABEL = {
  workspace: 'Your workspace',
  integration: 'Connected system',
  manual: 'Entered by hand',
  public: 'Public record',
} as const;

const ExplainThis: React.FC<ExplainThisProps> = ({
  provenance,
  accent = colors.successDark,
  align = 'right',
}) => {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const wrapRef = useRef<HTMLSpanElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    const onClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) close();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    closeRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [open, close]);

  const blocked = isBlocked(provenance);

  return (
    <span ref={wrapRef} style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={`Where ${provenance.label} comes from`}
        onClick={() => setOpen((v) => !v)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '1.15rem',
          height: '1.15rem',
          padding: 0,
          border: 'none',
          borderRadius: '999px',
          background: 'transparent',
          color: blocked ? colors.warningDark : colors.textTertiary,
          cursor: 'pointer',
        }}
      >
        {blocked ? <AlertTriangle size={13} aria-hidden /> : <Info size={13} aria-hidden />}
      </button>

      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label={`Where ${provenance.label} comes from`}
          style={{
            position: 'absolute',
            top: '1.6rem',
            [align]: 0,
            zIndex: 60,
            width: 'min(23rem, 84vw)',
            maxHeight: '24rem',
            overflowY: 'auto',
            background: colors.paperRaised,
            border: `1px solid ${colors.textPlaceholder}`,
            borderTop: `3px solid ${accent}`,
            borderRadius: '12px',
            boxShadow: '0 12px 34px rgba(16,33,29,0.16)',
            padding: '0.9rem 1rem 1rem',
            textAlign: 'left',
            fontFamily: 'inherit',
          }}
        >
          <header style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: typography.lg, fontWeight: 700 }}>
                {provenance.label}
              </h3>
              {provenance.displayValue ? (
                <p
                  style={{
                    margin: '0.1rem 0 0',
                    fontSize: typography.sm,
                    color: colors.textTertiary,
                  }}
                >
                  showing {provenance.displayValue}
                </p>
              ) : null}
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={close}
              aria-label="Close"
              style={{
                border: 'none',
                background: 'transparent',
                color: colors.textTertiary,
                cursor: 'pointer',
                fontSize: typography.lg,
                lineHeight: 1,
              }}
            >
              &times;
            </button>
          </header>

          <Section title="How it is worked out">
            <p style={{ margin: 0, fontSize: typography.md, color: colors.textDark }}>
              {provenance.formula}
            </p>
            {provenance.notation ? (
              <FormulaNotation
                latex={provenance.notation.latex}
                spoken={provenance.notation.spoken}
              />
            ) : null}
          </Section>

          <Section title="Where the data comes from">
            <ul
              style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: '0.45rem' }}
            >
              {provenance.sources.map((s) => (
                <li key={s.label} style={{ fontSize: typography.base }}>
                  <span style={{ display: 'flex', gap: '0.4rem', alignItems: 'baseline' }}>
                    <span style={{ color: colors.textDark, fontWeight: 600 }}>{s.label}</span>
                    {s.href ? (
                      <a
                        href={s.href}
                        style={{
                          color: accent,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.15rem',
                        }}
                      >
                        open <ExternalLink size={10} aria-hidden />
                      </a>
                    ) : null}
                  </span>
                  <span style={{ color: colors.textTertiary, fontSize: typography.sm }}>
                    {KIND_LABEL[s.kind]}
                    {s.detail ? ` · ${s.detail}` : ''}
                    {typeof s.rowCount === 'number'
                      ? ` · ${s.rowCount === 0 ? 'nothing here yet' : `${s.rowCount} record${s.rowCount === 1 ? '' : 's'}`}`
                      : ''}
                  </span>
                </li>
              ))}
            </ul>
          </Section>

          {provenance.gaps.length > 0 ? (
            <Section title="What this number cannot see">
              <ul
                style={{
                  margin: 0,
                  padding: 0,
                  listStyle: 'none',
                  display: 'grid',
                  gap: '0.55rem',
                }}
              >
                {provenance.gaps.map((g) => (
                  <li key={g.statement} style={{ fontSize: typography.base }}>
                    <span
                      style={{
                        display: 'inline-block',
                        fontSize: typography.xs,
                        fontWeight: 700,
                        letterSpacing: '0.06em',
                        textTransform: 'uppercase',
                        color: SEVERITY_COLOR[g.severity],
                        marginBottom: '0.1rem',
                      }}
                    >
                      {SEVERITY_LABEL[g.severity]}
                    </span>
                    <p style={{ margin: 0, color: colors.textDark }}>{g.statement}</p>
                    {g.remedy ? (
                      <p
                        style={{
                          margin: '0.15rem 0 0',
                          color: colors.textTertiary,
                          fontSize: typography.sm,
                        }}
                      >
                        {g.remedy}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}

          {provenance.asOf ? (
            <p
              style={{ margin: '0.75rem 0 0', fontSize: typography.sm, color: colors.textTertiary }}
            >
              Inputs last refreshed {provenance.asOf}.
            </p>
          ) : null}
        </div>
      ) : null}
    </span>
  );
};

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section style={{ marginTop: '0.8rem' }}>
    <h4
      style={{
        margin: '0 0 0.3rem',
        fontSize: typography.xs,
        fontWeight: 700,
        letterSpacing: '0.07em',
        textTransform: 'uppercase',
        color: colors.textTertiary,
      }}
    >
      {title}
    </h4>
    {children}
  </section>
);

export default ExplainThis;
