import React from 'react';

/** Thin receipt line for LAM Tier C execution (also shown inside Details disclosure). */
export function LamExecutionSummary({ lamExecution }: { lamExecution: unknown }) {
  if (!lamExecution || typeof lamExecution !== 'object') return null;
  const steps = (lamExecution as { steps?: unknown }).steps;
  if (!Array.isArray(steps)) return null;
  const summary = steps
    .map((s: unknown) => {
      if (!s || typeof s !== 'object') return '';
      const o = s as Record<string, unknown>;
      return `${o.stepIndex}: ${o.status} (${o.actionKind}/${o.target})`;
    })
    .filter(Boolean)
    .join(' · ');
  if (!summary) return null;
  return (
    <div
      style={{
        marginTop: '0.35rem',
        fontSize: '0.72rem',
        color: 'var(--ml-color-text-primary, #64748b)',
        lineHeight: 1.45,
      }}
      data-testid="phil-lam-execution-summary"
    >
      Plan run: {summary}
    </div>
  );
}
