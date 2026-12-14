import React, { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { GRANT_WORKSPACE_TOKENS as T, GRANTS_ACCENT } from '../grantWorkspaceTokens';
import type { IntakeStatus } from '../../types/intake';

export interface NofoIntakeStepsProps {
  status: IntakeStatus;
  fileName: string;
  /** Injectable clock so the elapsed counter is deterministic in tests. */
  nowMs?: () => number;
}

/** The three phases intake actually has, in the reader's terms. */
const STEPS: ReadonlyArray<{ key: IntakeStatus; label: string; hint: string }> = [
  {
    key: 'uploading',
    label: 'Reading the notice',
    hint: 'Text is pulled out of the PDF in your browser.',
  },
  {
    key: 'parsing',
    label: 'Pulling out the terms',
    hint: 'Deadlines, award size, eligibility rules, and the questions asked.',
  },
  {
    key: 'writing',
    label: 'Checking you against them',
    hint: 'Every rule compared to what we already know about your organization.',
  },
];

const ORDER: IntakeStatus[] = ['uploading', 'parsing', 'writing', 'done'];

/**
 * What the intake is doing, while it does it.
 *
 * NO PERCENTAGE AND NO BAR. Two of these three phases are single opaque round
 * trips, so nothing here can know how far through one is. A bar creeping toward
 * 90% would be invented, and people calibrate how long to wait on exactly that
 * number. What is true and worth showing: which phase is running, which are
 * finished, and a seconds counter so a slow notice reads as working rather than
 * as hung.
 *
 * The steps are listed up front rather than revealed one at a time, so the wait
 * has a known shape from the first moment instead of an unknown number of
 * surprises.
 */
const NofoIntakeSteps: React.FC<NofoIntakeStepsProps> = ({ status, fileName, nowMs }) => {
  const clock = nowMs ?? (() => Date.now());
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const started = clock();
    const tick = setInterval(() => setElapsed(Math.floor((clock() - started) / 1000)), 1000);
    return () => clearInterval(tick);
    // Measures the whole run, so it is deliberately started once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeIndex = ORDER.indexOf(status);

  return (
    <div
      data-testid="nofo-intake-steps"
      style={{ fontFamily: T.font, padding: '0.5rem 0 0.25rem' }}
    >
      <p
        style={{
          margin: '0 0 1.4rem',
          fontSize: '0.82rem',
          color: T.muted,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
        title={fileName}
      >
        {fileName}
      </p>

      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '1.15rem' }}>
        {STEPS.map((step, index) => {
          const done = index < activeIndex;
          const active = index === activeIndex;
          return (
            <li
              key={step.key}
              data-testid={`nofo-step-${step.key}`}
              data-state={done ? 'done' : active ? 'active' : 'waiting'}
              style={{
                display: 'flex',
                gap: '0.85rem',
                alignItems: 'flex-start',
                opacity: done || active ? 1 : 0.4,
                transition: 'opacity 0.3s ease',
              }}
            >
              <span
                aria-hidden
                style={{
                  width: '1.55rem',
                  height: '1.55rem',
                  borderRadius: '999px',
                  flexShrink: 0,
                  display: 'grid',
                  placeItems: 'center',
                  marginTop: '0.05rem',
                  border: `1.4px solid ${done ? 'var(--ml-color-success)' : active ? GRANTS_ACCENT : T.borderStrong}`,
                  color: done ? 'var(--ml-color-success)' : GRANTS_ACCENT,
                  transition: 'border-color 0.3s ease, color 0.3s ease',
                }}
              >
                {done ? (
                  <Check size={12} />
                ) : active ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : null}
              </span>
              <span style={{ minWidth: 0 }}>
                <span
                  style={{
                    display: 'block',
                    fontSize: '0.95rem',
                    fontWeight: 600,
                    color: T.ink,
                    lineHeight: 1.35,
                    letterSpacing: '-0.01em',
                  }}
                >
                  {step.label}
                  {active ? (
                    <span
                      style={{
                        color: T.muted,
                        fontWeight: 500,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {' '}
                      · {elapsed}s
                    </span>
                  ) : null}
                </span>
                <span
                  style={{
                    display: 'block',
                    fontSize: '0.8rem',
                    color: T.muted,
                    lineHeight: 1.5,
                    marginTop: '0.12rem',
                  }}
                >
                  {step.hint}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
};

export default NofoIntakeSteps;
