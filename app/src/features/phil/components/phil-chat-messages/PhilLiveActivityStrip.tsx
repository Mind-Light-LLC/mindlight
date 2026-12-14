import React from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Compass,
  PenLine,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Wand2,
  type LucideIcon,
} from 'lucide-react';
import type {
  PhilLiveActivityEntry,
  PhilLiveGateState,
  PhilActivityPhase,
  PhilEvalStatus,
} from '../../hooks/philLiveActivity';
import { PHIL_STEP_DOT } from './philStepsFoldSummary';
import styles from './philStepRows.module.css';

/**
 * The stages a finished turn went through, and the artifact gate's report when
 * a high-risk draft was checked. Driven only by the real `phase_v1` / `eval_v1`
 * frames the Edge emits (#598): the copy is the server's bounded label, the
 * surface is the tab a read consulted, and the gate line is the evaluator's own
 * summary. A pass reads "ready for your review", never approved or sent.
 *
 * The live strip that once showed the current phase while a turn streamed was
 * replaced by the one-line progress view (`../turnProgress/`), which reads the
 * same phase label. A warning (held back, a failed check, blocked) uses the
 * danger colour that sits on the page, `--ml-color-danger`, never
 * `--ml-color-danger-ink`. Presentational only. No `any`.
 */

/** Closed presentation map: one icon per lifecycle phase. Copy never lives here. */
const PHASE_ICON: Record<PhilActivityPhase, LucideIcon> = {
  routing: Compass,
  reading: BookOpen,
  acting: Wand2,
  writing: PenLine,
  checking: ShieldCheck,
  awaiting_review: UserCheck,
  blocked: ShieldAlert,
  complete: Check,
};

const GATE_ICON: Record<PhilEvalStatus, LucideIcon> = {
  checking: ShieldCheck,
  ready_for_review: Check,
  held_back: ShieldAlert,
  check_failed: AlertTriangle,
};

const gateIsWarning = (status: PhilEvalStatus): boolean =>
  status === 'held_back' || status === 'check_failed';

/** A stable gate reason code (`unsupported_quantitative_claim`) as readable words. */
const readableReason = (code: string): string => code.replace(/[_-]+/g, ' ').trim();

function LineMark({ Icon, warning }: { Icon: LucideIcon; warning: boolean }) {
  return (
    <Icon
      size={13}
      strokeWidth={2.4}
      className={`${styles.phaseIcon} ${warning ? styles.phaseWarning : ''}`}
      aria-hidden
    />
  );
}

function PhaseLine({
  phase,
  label,
  surface,
}: {
  phase: PhilActivityPhase;
  label: string;
  surface?: string;
}) {
  const warning = phase === 'blocked';
  const redundantSurface =
    Boolean(surface) && label.trim().toLowerCase() === `reading ${surface!.trim().toLowerCase()}`;
  return (
    <div data-testid="phil-live-activity-phase" data-phase={phase} className={styles.phase}>
      <LineMark Icon={PHASE_ICON[phase]} warning={warning} />
      <span className={warning ? styles.phaseWarning : undefined}>
        {label}
        {surface && !redundantSurface ? (
          <>
            {PHIL_STEP_DOT}
            <span data-testid="phil-live-activity-surface">{surface}</span>
          </>
        ) : null}
      </span>
    </div>
  );
}

function GateLine({ gate }: { gate: PhilLiveGateState }) {
  const warning = gateIsWarning(gate.status);
  return (
    <div data-testid="phil-live-activity-gate" data-status={gate.status} className={styles.phase}>
      <LineMark Icon={GATE_ICON[gate.status]} warning={warning} />
      <span className={warning ? styles.phaseWarning : undefined}>
        {gate.summary}
        {warning && gate.reasons.length > 0 ? (
          <>
            {PHIL_STEP_DOT}
            <span data-testid="phil-live-activity-reasons">
              {gate.reasons.map(readableReason).join(', ')}
            </span>
          </>
        ) : null}
      </span>
    </div>
  );
}

const lineStackStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.3rem',
  width: '100%',
};

/**
 * The retained trail on a COMPLETED turn: every phase and gate report in the
 * order they happened. Static (no spinners), shown inside "What Phil did" under
 * the retained step rows.
 */
export function PhilActivityTrail({ entries }: { entries: PhilLiveActivityEntry[] }) {
  if (entries.length === 0) return null;
  return (
    <div data-testid="phil-activity-trail" style={lineStackStyle}>
      {entries.map((entry) =>
        entry.kind === 'phase' ? (
          <PhaseLine
            key={entry.seq}
            phase={entry.phase}
            label={entry.label}
            surface={entry.surface}
          />
        ) : (
          <GateLine key={entry.seq} gate={entry} />
        ),
      )}
    </div>
  );
}
