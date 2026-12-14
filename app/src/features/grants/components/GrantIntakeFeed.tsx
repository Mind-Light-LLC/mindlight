/**
 * GrantIntakeFeed: narrated step tracker for the grant intake pipeline.
 *
 * Shows the four intake steps (extract, parse, write, done). Uses a minimal
 * IntakeStepRow subcomponent for icon + label rendering -- styled to match
 * the Phil thinking-feed aesthetic without deep-importing Phil internals
 * (cross-feature deep imports are a project non-negotiable violation).
 *
 * Steps are driven entirely by the status prop -- no streaming, no Phil turns.
 * Phil per-section drafting is Wave 2.
 */
import React, { useMemo } from 'react';
import type { IntakeStatus } from '../types/intake';

export interface GrantIntakeFeedProps {
  status: IntakeStatus;
  /** Override the plan message shown above the step list. */
  planMessage?: string;
}

const DEFAULT_PLAN_MESSAGE = 'Extracting funder questions and timeline from your NOFO...';

type StepStatus = 'pending' | 'active' | 'done' | 'error';

// ── Minimal step row (mirrors Phil thinking feed visual language) ──────────────

interface IntakeStepRowProps {
  label: string;
  status: StepStatus;
}

const IntakeStepRow: React.FC<IntakeStepRowProps> = ({ label, status }) => {
  const isDone = status === 'done';
  const isActive = status === 'active';

  const iconContent = (() => {
    if (isDone) {
      return (
        <svg width="15" height="15" viewBox="0 0 15 15" fill="none" aria-hidden="true">
          <path
            d="M3 7.5L6.5 11L12 4"
            stroke="var(--ml-color-text-primary, #111827)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    }
    if (isActive) {
      return (
        <svg
          width="14"
          height="14"
          viewBox="0 0 14 14"
          fill="none"
          aria-hidden="true"
          style={{ animation: 'spin 1s linear infinite' }}
        >
          <circle cx="7" cy="7" r="5.5" stroke="#9B59B6" strokeWidth="2" strokeDasharray="20 15" />
        </svg>
      );
    }
    return (
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <circle
          cx="6"
          cy="6"
          r="4.5"
          stroke="var(--ml-color-text-muted, #d1d5db)"
          strokeWidth="1.5"
        />
      </svg>
    );
  })();

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        fontSize: '0.78rem',
        lineHeight: 1.5,
        color: isDone
          ? 'var(--ml-color-text-muted, #4b5563)'
          : isActive
            ? 'var(--ml-color-text-primary, #111827)'
            : 'var(--ml-color-text-muted, #9ca3af)',
      }}
    >
      <span
        style={{
          width: 18,
          height: 18,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {iconContent}
      </span>
      <span style={{ fontWeight: isActive ? 600 : 500 }}>{label}</span>
    </div>
  );
};

// ── Step definitions and status derivation ────────────────────────────────────

interface StepDef {
  key: string;
  label: string;
}

const STEP_DEFS: ReadonlyArray<StepDef> = [
  { key: 'read', label: 'Extracting text from PDF' },
  { key: 'parse', label: 'Parsing NOFO structure' },
  { key: 'write', label: 'Writing section outline' },
  { key: 'done', label: 'Done' },
];

function deriveStepStatuses(status: IntakeStatus): StepStatus[] {
  switch (status) {
    case 'idle':
      return ['pending', 'pending', 'pending', 'pending'];
    case 'uploading':
      return ['active', 'pending', 'pending', 'pending'];
    case 'parsing':
      return ['done', 'active', 'pending', 'pending'];
    case 'writing':
      return ['done', 'done', 'active', 'pending'];
    case 'done':
      return ['done', 'done', 'done', 'done'];
    case 'error':
      return ['done', 'pending', 'pending', 'pending'];
    default:
      // Exhaustive above; an unknown status reads as not started, never as done.
      return ['pending', 'pending', 'pending', 'pending'];
  }
}

// ── Component ─────────────────────────────────────────────────────────────────

const GrantIntakeFeed: React.FC<GrantIntakeFeedProps> = ({
  status,
  planMessage = DEFAULT_PLAN_MESSAGE,
}) => {
  const stepStatuses = useMemo(() => deriveStepStatuses(status), [status]);

  const steps = useMemo(
    () => STEP_DEFS.map((def, i) => ({ key: def.key, label: def.label, status: stepStatuses[i] })),
    [stepStatuses],
  );

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
        padding: '0.85rem 1rem',
        background: 'rgba(184,150,46,0.05)',
        borderRadius: '0.6rem',
        border: '1px solid rgba(184,150,46,0.15)',
      }}
    >
      <p
        style={{
          margin: 0,
          fontSize: '0.8rem',
          color: 'var(--ml-color-text-muted, #64748b)',
          fontStyle: 'italic',
          lineHeight: 1.45,
        }}
      >
        {planMessage}
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.42rem' }}>
        {steps.map((step) => (
          <IntakeStepRow key={step.key} label={step.label} status={step.status} />
        ))}
      </div>
    </div>
  );
};

export default GrantIntakeFeed;
