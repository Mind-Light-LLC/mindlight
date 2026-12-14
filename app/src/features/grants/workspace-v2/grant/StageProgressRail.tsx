/**
 * Seven-stage left rail for the grant application workspace (Boards 36 to 40).
 *
 * Shows the open application title and amount/deadline summary at the top,
 * the seven stages from `grantStageModel.ts` with step badges (checkmark when
 * complete, step number otherwise, active purple pill on the selected stage,
 * and stage 7 "Audit, in Memory and files" in a dashed frame that opens the
 * Memory and files sheet), plus the Readiness summary card at the bottom.
 *
 * Preserves the WAI-ARIA tablist contract (`role="tablist"`, `role="tab"`,
 * roving tabindex, ArrowLeft/ArrowRight/ArrowUp/ArrowDown, Home/End) and
 * `data-testid="stage-progress-rail"` plus the `progressbar` announcement.
 */
import React, { useRef } from 'react';
import type { KeyboardEvent } from 'react';

import { openMemoryHub } from '@lib/openMemoryHub';
import {
  GRANT_WORKSPACE_TOKENS as T,
  GRANTS_ACCENT,
  GRANT_TYPE,
  ON_ACCENT,
  SECTION_STATUS_COLORS,
  SUCCESS_SOFT,
} from '../grantWorkspaceTokens';
import { GRANT_STAGES, type GrantStage } from './grantStageModel';
import {
  deriveStageProgress,
  type StageProgressInput,
  type StageState,
} from './grantStageProgress';

export interface StageProgressRailProps {
  /** The stage currently being viewed. Independent of how far the work has got. */
  activeStage: GrantStage;
  onSelect: (stage: GrantStage) => void;
  /** Real counts the screen already holds. Absent inputs read as "not reached". */
  progress: StageProgressInput;
  ariaLabel?: string;
  /** Application title shown at the top of the rail. */
  applicationTitle?: string;
  /** Subtitle line under the title (amount, due date, days left). */
  applicationSubtitle?: string | null;
  /** Readiness summary lines shown in the bottom card of the rail. */
  readinessLines?: readonly string[];
  /** Optional children rendered inside the readiness card (e.g. milestone disclosure). */
  readinessFooter?: React.ReactNode;
}

const STAGE_COUNT = GRANT_STAGES.length;

/** Next enabled index stepping by `delta`, with wraparound. */
function step(from: number, delta: 1 | -1): number {
  return (from + delta + STAGE_COUNT) % STAGE_COUNT;
}

function badgeStyle(state: StageState, viewing: boolean, isAudit: boolean): React.CSSProperties {
  const base: React.CSSProperties = {
    width: 20,
    height: 20,
    borderRadius: 9999,
    fontSize: 11,
    fontWeight: 700,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  };
  if (viewing) {
    return {
      ...base,
      background: GRANTS_ACCENT,
      color: ON_ACCENT,
      border: `1px solid ${GRANTS_ACCENT}`,
    };
  }
  if (state === 'complete') {
    return {
      ...base,
      background: SUCCESS_SOFT,
      color: SECTION_STATUS_COLORS.done,
      border: 'none',
    };
  }
  if (isAudit) {
    return {
      ...base,
      background: 'transparent',
      color: T.muted,
      border: `1px dashed ${T.borderStrong}`,
    };
  }
  return {
    ...base,
    background: 'transparent',
    color: T.muted,
    border: `1px solid ${T.borderStrong}`,
  };
}

function StageProgressRail({
  activeStage,
  onSelect,
  progress,
  ariaLabel = 'Grant stage',
  applicationTitle,
  applicationSubtitle,
  readinessLines,
  readinessFooter,
}: StageProgressRailProps) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const derived = deriveStageProgress(progress);

  const moveTo = (index: number) => {
    const target = GRANT_STAGES[index];
    if (!target) return;
    onSelect(target.key);
    buttonRefs.current[index]?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        event.preventDefault();
        moveTo(step(index, 1));
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        event.preventDefault();
        moveTo(step(index, -1));
        break;
      case 'Home':
        event.preventDefault();
        moveTo(0);
        break;
      case 'End':
        event.preventDefault();
        moveTo(STAGE_COUNT - 1);
        break;
      default:
        break;
    }
  };

  const defaultReadinessLines = readinessLines ?? [derived.summary];

  return (
    <nav
      data-testid="stage-progress-rail"
      aria-label="Application stages"
      style={{
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
        padding: 0,
        fontFamily: T.font,
      }}
    >
      <style>{`
        .ml-stage-rail-badge::before { content: attr(data-badge); }
        .ml-stage-rail-audit-label::after { content: attr(data-audit-suffix); }
      `}</style>
      {applicationTitle && (
        <div
          style={{
            padding: '4px 8px 12px',
            borderBottom: '1px solid rgba(22, 22, 20, 0.08)',
            marginBottom: 8,
          }}
        >
          <div
            style={{
              fontFamily: T.serif,
              fontSize: 15,
              fontWeight: 700,
              color: T.ink,
              lineHeight: 1.25,
            }}
          >
            {applicationTitle}
          </div>
          {applicationSubtitle && (
            <div style={{ fontSize: 11.5, color: T.muted, marginTop: 3 }}>
              {applicationSubtitle}
            </div>
          )}
        </div>
      )}

      <div
        role="tablist"
        aria-label={ariaLabel}
        style={{ display: 'flex', flexDirection: 'column', gap: 2, width: '100%' }}
      >
        {GRANT_STAGES.map((entry, index) => {
          const state = derived.states[index]?.state ?? 'upcoming';
          const viewing = entry.key === activeStage;
          const isAudit = entry.key === 'audit';
          const stepNumber = index + 1;

          return (
            <button
              key={entry.key}
              ref={(node) => {
                buttonRefs.current[index] = node;
              }}
              type="button"
              role="tab"
              aria-label={entry.label}
              aria-selected={viewing}
              aria-current={viewing ? 'step' : undefined}
              tabIndex={viewing ? 0 : -1}
              onKeyDown={(event) => handleKeyDown(event, index)}
              onClick={() => {
                onSelect(entry.key);
                if (isAudit) {
                  openMemoryHub('audit');
                }
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                height: isAudit ? 36 : 38,
                padding: '0 10px',
                borderRadius: 10,
                background: viewing ? T.goldSoft : 'transparent',
                color: viewing ? T.gold : isAudit ? T.muted : T.ink,
                border: isAudit && !viewing ? `1px dashed ${T.borderStrong}` : 'none',
                marginTop: isAudit ? 6 : 0,
                fontSize: isAudit ? 13 : 13.5,
                fontWeight: viewing ? 700 : 600,
                cursor: 'pointer',
                fontFamily: 'inherit',
                textAlign: 'left',
                width: '100%',
              }}
            >
              <span
                aria-hidden
                className="ml-stage-rail-badge"
                data-badge={state === 'complete' && !viewing ? '✓' : String(stepNumber)}
                style={badgeStyle(state, viewing, isAudit)}
              />
              <span
                className={isAudit ? 'ml-stage-rail-audit-label' : undefined}
                data-audit-suffix={isAudit ? ', in Memory and files' : undefined}
                style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}
              >
                {entry.label}
              </span>
            </button>
          );
        })}
      </div>

      <div
        style={{
          marginTop: 12,
          padding: '10px 8px 0',
          borderTop: '1px solid rgba(22, 22, 20, 0.08)',
          fontSize: 11.5,
          color: T.muted,
          display: 'flex',
          flexDirection: 'column',
          gap: 3,
        }}
      >
        {defaultReadinessLines.map((line, idx) => (
          <span key={idx}>{line}</span>
        ))}
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={derived.percent}
          aria-valuetext={derived.summary}
          style={{ ...GRANT_TYPE.meta, color: T.muted, fontSize: 11, marginTop: 2 }}
        >
          {derived.summary}
        </div>
        {readinessFooter}
      </div>
    </nav>
  );
}

export default StageProgressRail;
