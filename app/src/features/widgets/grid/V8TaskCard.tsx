/** Renders a Phil-composed task card in draft (`draft.<id>`) and installed (`task.<uuid>`) modes. */
import { useId, useState } from 'react';
import { ChevronDown, ChevronUp, Clock, Play, ShieldCheck, Trash2 } from 'lucide-react';
import type { WidgetLevel } from '@api/domains/widgets/widgetTypes';
import { dispatchDashboardTabNavigation } from '@lib/dashboardNavigation';
import type { TaskDescriptorV1 } from '@lib/widgetDescriptorV1';
import { LEVEL_LABEL, NOT_RUN_YET, resultText, statusLine } from '../widgetCopy';
import type { CardVisibility } from './cardVisibility';
import { humanizeTaskTrigger, type InstalledTaskCard } from './customTaskCompose';
import styles from './v8ViewCard.module.css';

export type V8TaskCardProps =
  | {
      mode: 'draft';
      descriptor: TaskDescriptorV1;
      explanation?: string | null;
      visibility?: Exclude<CardVisibility, 'hidden'>;
      testOutput?: { readonly ok: boolean; readonly message: string } | null;
      saving?: boolean;
      error?: string | null;
      onTestOutput?: () => void;
      onConfirmSave?: () => void;
      onDiscardDraft?: () => void;
    }
  | {
      mode: 'installed';
      task: InstalledTaskCard;
      visibility?: Exclude<CardVisibility, 'hidden'>;
      pending?: 'run' | 'level' | 'remove' | null;
      error?: string | null;
      onRunNow?: () => void;
      onSetLevel?: (level: WidgetLevel) => void;
      onRemove?: () => void;
    };

const LEVELS: readonly WidgetLevel[] = ['suggest', 'approve', 'auto'];
const CITE_RULES: readonly [RegExp, string, string][] = [
  [/^(program|outcome)$/, 'Programs', 'programs'],
  [/^(donation|donor)$/, 'Donations', 'donors'],
  [/^(financial|transaction|budget)$/, 'Finances', 'financials'],
  [/^(fund|grant_allocation)$/, 'Funds', 'financials:funds'],
  [/^(grant|opportunity|foundation|grant_application|past_answer)$/, 'Grants', 'grants'],
  [/^team$/, 'Team', 'team:directory'],
  [/^event$/, 'Events', 'events'],
  [/^nonprofit$/, 'Giving Map', 'discovery-map'],
];
const humanize = (s: string) => {
  const c = s.trim().replace(/[.\-_]+/g, ' ');
  return c ? c[0].toUpperCase() + c.slice(1) : s;
};
function extractCitations(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  const seen = new Map<string, string | null>();
  for (const item of raw) {
    const kind = item && typeof item === 'object' ? (item as { kind?: unknown }).kind : null;
    if (typeof kind !== 'string') continue;
    const hit = CITE_RULES.find(([re]) => re.test(kind));
    seen.set(hit?.[1] ?? 'Workspace record', hit?.[2] ?? null);
  }
  return [...seen.entries()].map(([label, tab]) => ({ label, tab }));
}

export function V8TaskCard(props: V8TaskCardProps) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId(),
    s = styles,
    isDraft = props.mode === 'draft',
    isSummary = props.visibility === 'summary';
  const d = isDraft ? props.descriptor : props.task.descriptor;
  const title = d?.title ?? (isDraft ? '' : props.task.title);
  const summary = d?.summary ?? (isDraft ? '' : props.task.summary);
  const actions = d?.actions ?? ['run_workspace_task'];
  const lr = isDraft ? null : props.task.latestRun;
  const runView = lr
    ? {
        status: lr.status,
        finishedAt: lr.finishedAt,
        createdAt: lr.createdAt,
        summary: lr.resultSummary,
        citations: [],
      }
    : null;
  const cites = !isDraft && !isSummary && lr ? extractCitations(lr.resultCitations) : [];
  const runText = isSummary
    ? 'Summary access: task actions and run details are restricted.'
    : (resultText(runView) ?? `${NOT_RUN_YET}.`);
  const trigger = humanizeTaskTrigger(isDraft ? null : props.task.schedule, d?.trigger ?? null);

  return (
    <div
      className={`${s.viewRoot} ${s.taskRoot}`}
      data-card-kind="standing-task"
      data-testid={isDraft ? 'v8-task-card-draft' : 'v8-task-card'}
    >
      {props.mode === 'draft' && (
        <div className={s.reviewBar} role="region" aria-label="Review task card">
          <span className={s.reviewCopy}>Review Phil&apos;s task before saving</span>
          <div className={s.reviewActions}>
            {props.onTestOutput && (
              <button type="button" className={s.ghostBtn} onClick={props.onTestOutput}>
                Test output
              </button>
            )}
            {props.onDiscardDraft && (
              <button
                type="button"
                className={s.ghostBtn}
                disabled={props.saving}
                onClick={props.onDiscardDraft}
              >
                Discard
              </button>
            )}
            {props.onConfirmSave && (
              <button
                type="button"
                className={s.primaryBtn}
                disabled={props.saving}
                onClick={props.onConfirmSave}
              >
                {props.saving ? 'Saving...' : 'Save card'}
              </button>
            )}
          </div>
        </div>
      )}
      <div className={s.taskHeader}>
        <h3 className={s.taskTitle}>{title}</h3>
        <span className={s.cadencePill} data-testid="v8-task-cadence-pill">
          <Clock size={12} aria-hidden="true" />
          {trigger}
        </span>
      </div>
      <p className={s.developingPrompt}>
        {props.mode === 'draft' ? props.explanation?.trim() || summary : summary}
      </p>
      <div className={s.pillGroup} aria-label="Task actions">
        {actions.map((a) => (
          <span key={a} className={s.actionChip}>
            <ShieldCheck size={11} aria-hidden="true" />
            {humanize(a)}
          </span>
        ))}
      </div>
      {props.mode === 'draft' && props.testOutput && (
        <div
          role={props.testOutput.ok ? 'status' : 'alert'}
          className={`${s.inlineBox} ${props.testOutput.ok ? s.inlineOk : s.inlineAlert}`}
          data-testid="v8-task-test-output"
        >
          {props.testOutput.message}
        </div>
      )}
      {props.mode === 'installed' && (
        <>
          <div className={s.inlineBox}>
            <span role="status">{statusLine(runView)}</span>
            <p className={s.developingPrompt}>{runText}</p>
            {cites.length > 0 && (
              <ul className={`${s.pillGroup} ${s.plainList}`} aria-label="Task citations">
                {cites.map((c) => (
                  <li key={c.label}>
                    {c.tab ? (
                      <button
                        type="button"
                        className={s.triggerBadge}
                        onClick={() => dispatchDashboardTabNavigation(c.tab!, `Open ${c.label}`)}
                      >
                        {c.label}
                      </button>
                    ) : (
                      <span className={s.actionChip}>{c.label}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <fieldset className={s.levelFieldset}>
            <legend className={s.levelLegend}>How much Phil does</legend>
            <div className={s.authorityTrack}>
              {LEVELS.map((v) => (
                <button
                  key={v}
                  type="button"
                  className={s.pillOption}
                  aria-pressed={props.task.level === v}
                  disabled={props.pending === 'level' || isSummary}
                  onClick={() => props.task.level !== v && props.onSetLevel?.(v)}
                >
                  {LEVEL_LABEL[v]}
                </button>
              ))}
            </div>
          </fieldset>
          <div className={s.pillGroup}>
            <button
              type="button"
              className={s.primaryBtn}
              disabled={props.pending === 'run' || !props.onRunNow || isSummary}
              onClick={props.onRunNow}
            >
              <Play size={12} aria-hidden="true" />{' '}
              {props.pending === 'run' ? 'Running...' : 'Run now'}
            </button>
            <button
              type="button"
              className={s.ghostBtn}
              aria-expanded={expanded}
              aria-controls={detailsId}
              onClick={() => setExpanded((p) => !p)}
            >
              {expanded ? 'Hide details' : 'Details'}{' '}
              {expanded ? (
                <ChevronUp size={12} aria-hidden="true" />
              ) : (
                <ChevronDown size={12} aria-hidden="true" />
              )}
            </button>
            {props.onRemove && (
              <button
                type="button"
                className={s.ghostBtn}
                disabled={props.pending === 'remove' || isSummary}
                onClick={props.onRemove}
              >
                <Trash2 size={12} aria-hidden="true" />{' '}
                {props.pending === 'remove' ? 'Removing...' : 'Remove card'}
              </button>
            )}
          </div>
          {expanded && (
            <div id={detailsId} className={s.inlineBox} data-testid="v8-task-details">
              <span>{summary}</span>
              {(d?.reads?.length ?? 0) > 0 && (
                <span>Sources: {d!.reads.map(humanize).join(', ')}</span>
              )}
              {(d?.forbids?.length ?? 0) > 0 && (
                <span>
                  Guardrails:{' '}
                  {d!.forbids.map((f) => humanize(f).replace(/^Send /, 'Never sends ')).join(', ')}
                </span>
              )}
            </div>
          )}
        </>
      )}
      {props.error && (
        <div role="alert" className={`${s.inlineBox} ${s.inlineAlert}`}>
          {props.error}
        </div>
      )}
      <footer className={s.groundedFoot}>
        Built by Phil · {isDraft ? 'Draft task awaiting review' : 'Standing Phil task'}
      </footer>
    </div>
  );
}
