import { createContext, useContext } from 'react';
import { GlassCard } from '@components/ui/glass';
import { dispatchDashboardTabNavigation } from '@lib/dashboardNavigation';
import { typography } from '@styles/tokens';
import {
  actionButtonStyle,
  bodyStyle,
  cardStyle,
  chipStyle,
  footerStyle,
  kindStyle,
  levelGroupStyle,
  levelRadioStyle,
  metaStyle,
  MUTED_INK,
  runToneCardStyle,
  runToneStatusStyle,
  titleStyle,
} from './widgetCardStyles';
import {
  LEVEL_LABEL,
  NOT_RUN_YET,
  resultText,
  runTone,
  statusLine,
  taskCostLine,
  taskMetaLine,
} from './widgetCopy';
import type { TaskWidgetView, WidgetLevel } from './widgetTypes';

const LEVELS: readonly WidgetLevel[] = ['suggest', 'approve', 'auto'];

export interface WidgetLevelActionsContextValue {
  onSetLevel?: (installId: string, level: WidgetLevel) => void;
  pendingLevelIds?: ReadonlySet<string>;
}

export const WidgetLevelActionsContext = createContext<WidgetLevelActionsContextValue>({});

export interface TaskWidgetCardProps {
  task: TaskWidgetView;
  accent: string;
  /**
   * Asks the task runner to run this install now. Absent until the runner's run-now
   * endpoint ships, and then the button shows, disabled, saying why.
   */
  onRunNow?: (installId: string) => void;
  /** A run-now request for this install is in flight. */
  runPending?: boolean;
  /** Writes a new level through widgetLayoutApi.setLevel. */
  onSetLevel?: (installId: string, level: WidgetLevel) => void;
  /** A level change request for this install is in flight. */
  levelPending?: boolean;
  now?: Date;
}

/**
 * One task: what it is, what it found last time, how much Phil does, and Run now
 * (spec.md, "The task card"). The three-way radiogroup labelled "How much Phil does"
 * writes through widgetLayoutApi.setLevel.
 */
export function TaskWidgetCard({
  task,
  accent,
  onRunNow,
  runPending = false,
  onSetLevel,
  levelPending,
  now,
}: TaskWidgetCardProps) {
  const levelCtx = useContext(WidgetLevelActionsContext);
  const resolvedOnSetLevel = onSetLevel ?? levelCtx.onSetLevel;
  const resolvedLevelPending =
    levelPending ?? levelCtx.pendingLevelIds?.has(task.installId) ?? false;
  const result = resultText(task.latestRun);
  const runDisabled = !onRunNow || runPending;
  const titleId = `widget-${task.installId}-title`;
  const tone = runTone(task.latestRun);

  return (
    <GlassCard
      accent={accent}
      style={{ ...cardStyle, ...runToneCardStyle(tone) }}
      aria-labelledby={titleId}
      data-widget-kind="task"
      data-run-tone={tone}
    >
      <div>
        <h3 id={titleId} style={titleStyle}>
          {task.title}
        </h3>
        <p style={metaStyle}>
          <span style={kindStyle}>{taskCostLine(task)}</span> · {taskMetaLine(task)}
        </p>
      </div>

      <p style={result ? bodyStyle : { ...bodyStyle, color: MUTED_INK }}>{result ?? NOT_RUN_YET}</p>

      {task.latestRun && task.latestRun.citations.length > 0 ? (
        <ul
          aria-label="Where this came from"
          style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', margin: 0, padding: 0 }}
        >
          {task.latestRun.citations.map((link) => (
            <li key={link.key} style={{ listStyle: 'none' }}>
              {link.navTarget ? (
                <button
                  type="button"
                  style={{ ...chipStyle(accent), cursor: 'pointer', fontFamily: 'inherit' }}
                  onClick={() =>
                    dispatchDashboardTabNavigation(link.navTarget!, `Open ${link.label}`)
                  }
                >
                  {link.label}
                </button>
              ) : (
                <span style={chipStyle(MUTED_INK)}>{link.label}</span>
              )}
            </li>
          ))}
        </ul>
      ) : null}

      <div style={footerStyle}>
        <div
          style={{
            ...metaStyle,
            display: 'inline-flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.45rem',
          }}
        >
          <span>How much Phil does:</span>
          <div role="radiogroup" aria-label="How much Phil does" style={levelGroupStyle}>
            {LEVELS.map((lvl) => {
              const selected = task.level === lvl;
              const disabled = resolvedLevelPending || (!resolvedOnSetLevel && !selected);
              return (
                <button
                  key={lvl}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={disabled}
                  style={levelRadioStyle(accent, selected, disabled)}
                  onClick={() => {
                    if (!selected) resolvedOnSetLevel?.(task.installId, lvl);
                  }}
                >
                  {LEVEL_LABEL[lvl]}
                </button>
              );
            })}
          </div>
        </div>
        <span
          style={{ ...metaStyle, fontSize: typography.xs, ...runToneStatusStyle(tone) }}
          role="status"
        >
          {statusLine(task.latestRun, now)}
        </span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          style={actionButtonStyle(accent, runDisabled)}
          disabled={runDisabled}
          aria-busy={runPending || undefined}
          onClick={() => onRunNow?.(task.installId)}
        >
          {runPending ? 'Starting…' : 'Run now'}
        </button>
        {!onRunNow ? (
          <span style={{ ...metaStyle, fontSize: typography.xs }}>
            Run now opens when the task runner ships.
          </span>
        ) : null}
      </div>
    </GlassCard>
  );
}
