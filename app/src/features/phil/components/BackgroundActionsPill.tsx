/**
 * Lazy-loaded background actions UI pill and headless stream executor.
 * Kept out of the eager workspace shell chunk so zero bytes load until a
 * background action actually runs.
 */
import type { CSSProperties } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { fetchPhilChatNdjsonStream } from '@api/domains/intelligence/philChatNdjsonStream';
import { radius, shadows, typography } from '@styles/tokens';
import {
  useBackgroundActionRunner,
  type BackgroundActionJob,
} from '../hooks/useBackgroundActionRunner';
import { BackgroundStatusStack } from './BackgroundTasksTray';

export const BACKGROUND_ACTION_COMPLETED_EVENT = 'ml-background-action-completed';

export interface BackgroundActionsPillProps {
  setActiveTab: (tabId: string) => void;
}

const ACTION_TOOL_RE =
  /^(create_|update_|delete_|stage_|apply_|set_|add_|start_orchestration|schedule_cloud_agent)/i;
const STAGING_HINT_RE = /\b(stag|approv|draft|propos|write|creat|queue|board)\w*/i;
const WORK_ITEM_QUERY_KEYS = new Set([
  'philWorkItems',
  'phil_work_items',
  'boardItems',
  'memberTasks',
]);

export function resolveBackgroundStepLabel(frame: {
  type: string;
  payload: Record<string, unknown>;
}): string {
  const { payload } = frame;
  const toolName = typeof payload.toolName === 'string' ? payload.toolName.trim() : '';
  if (toolName && ACTION_TOOL_RE.test(toolName)) return 'Staging for approval...';
  for (const key of ['phase', 'label', 'title', 'text', 'message']) {
    const raw = payload[key];
    if (typeof raw === 'string' && STAGING_HINT_RE.test(raw)) return 'Staging for approval...';
  }
  return 'Reading workspace records...';
}

export async function executeBackgroundActionTurn(args: {
  job: BackgroundActionJob;
  signal: AbortSignal;
  updateJob: (jobId: string, patch: Partial<BackgroundActionJob>) => void;
  getDeps: () => {
    nonprofitId: string | null;
    bumpTabSignal: (modeKey: string, delta?: number) => void;
    queryClient: QueryClient | undefined;
  };
}): Promise<void> {
  const { job, signal, updateJob, getDeps } = args;
  const { id, nonprofitId, title, prompt, targetTab, onStagedNavigateTab } = job;
  const pageContext = targetTab ? targetTab.split(':')[0] || undefined : undefined;
  const markRunning = (stepLabel: string) => {
    if (!signal.aborted) updateJob(id, { status: 'running', stepLabel });
  };

  try {
    if (signal.aborted) return;
    const envelope = await fetchPhilChatNdjsonStream(
      {
        nonprofitId,
        prompt,
        ...(pageContext ? { pageContext } : {}),
      },
      {
        abortSignal: signal,
        onAccepted: () => markRunning('Reading workspace records...'),
        onProgressFrame: (frame) => markRunning(resolveBackgroundStepLabel(frame)),
        onModelDelta: () => markRunning('Staging for approval...'),
        onProvisionalDelta: () => markRunning('Staging for approval...'),
      },
    );
    if (signal.aborted) return;

    const rawStatus = typeof envelope?.status === 'string' ? envelope.status : '';
    const rawError = typeof envelope?.error === 'string' ? envelope.error.trim() : '';
    const msgObj =
      envelope?.message && typeof envelope.message === 'object'
        ? (envelope.message as Record<string, unknown>)
        : null;
    const summaryText =
      typeof msgObj?.text === 'string' && msgObj.text.trim().length > 0 ? msgObj.text.trim() : null;

    if (rawStatus === 'failed' || rawStatus === 'error' || rawError.length > 0) {
      updateJob(id, {
        status: 'failed',
        stepLabel: 'Failed',
        errorMessage: rawError || summaryText || 'Action could not be staged.',
        completedAt: Date.now(),
      });
      return;
    }

    updateJob(id, {
      status: 'completed',
      stepLabel: 'Ready on Board',
      summaryText,
      completedAt: Date.now(),
    });

    const { bumpTabSignal, queryClient } = getDeps();
    bumpTabSignal('team');
    const rootTarget = targetTab ? targetTab.split(':')[0] : null;
    if (rootTarget && rootTarget !== 'team') bumpTabSignal(rootTarget);

    if (queryClient) {
      void queryClient.invalidateQueries({
        predicate: (q) => q.queryKey.some((part) => WORK_ITEM_QUERY_KEYS.has(String(part))),
      });
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(BACKGROUND_ACTION_COMPLETED_EVENT, {
          detail: { jobId: id, nonprofitId, title, targetTab, onStagedNavigateTab },
        }),
      );
    }
  } catch (err) {
    if (signal.aborted) return;
    const message =
      err instanceof Error && err.message.trim() ? err.message.trim() : 'Action failed.';
    updateJob(id, {
      status: 'failed',
      stepLabel: 'Failed',
      errorMessage: message,
      completedAt: Date.now(),
    });
  }
}

const CONTAINER_STYLE: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.55rem',
  maxWidth: '24rem',
  padding: '0.5rem 0.7rem 0.5rem 0.75rem',
  borderRadius: radius.pill,
  border: '1px solid var(--ml-color-border-strong)',
  background: 'var(--ml-color-surface-elevated)',
  color: 'var(--ml-color-text-primary)',
  boxShadow: shadows.lg,
  fontFamily: typography.family,
  fontSize: typography.sm,
  lineHeight: typography.snug,
};

const RUNNING_DOT_STYLE: CSSProperties = {
  width: '0.5rem',
  height: '0.5rem',
  borderRadius: radius.full,
  background: 'var(--ml-color-accent-gold)',
  flexShrink: 0,
};

const TEXT_GROUP_STYLE: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '0.35rem',
  minWidth: 0,
  color: 'var(--ml-color-text-primary)',
  fontWeight: typography.medium,
};

const MUTED_SPAN_STYLE: CSSProperties = {
  color: 'var(--ml-color-text-muted)',
  fontWeight: typography.normal,
};

const REVIEW_BTN_STYLE: CSSProperties = {
  border: '1px solid var(--ml-color-border-strong)',
  borderRadius: radius.pill,
  background: 'var(--ml-color-accent-gold)',
  color: 'var(--ml-color-accent-gold-ink)',
  padding: '0.2rem 0.6rem',
  fontFamily: typography.family,
  fontSize: typography.xs,
  fontWeight: typography.bold,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

const DISMISS_BTN_STYLE: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '1.4rem',
  height: '1.4rem',
  padding: 0,
  border: 'none',
  borderRadius: radius.full,
  background: 'transparent',
  color: 'var(--ml-color-text-muted)',
  cursor: 'pointer',
  flexShrink: 0,
};

/** The running tray: server tasks (behind `agent_tasks`) above this tab's runs. */
export function BackgroundActionsPill({ setActiveTab }: BackgroundActionsPillProps) {
  return <BackgroundStatusStack inTab={<InTabStatus setActiveTab={setActiveTab} />} />;
}

function InTabStatus({ setActiveTab }: BackgroundActionsPillProps) {
  const { jobs, activeJobs, dismissJob, dismissAll } = useBackgroundActionRunner();

  if (jobs.length === 0) return null;

  if (activeJobs.length > 0) {
    const current = activeJobs[activeJobs.length - 1];
    const countLabel =
      activeJobs.length === 1 ? '1 action running' : `${activeJobs.length} actions running`;
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="background-actions-pill"
        title={current.title}
        style={CONTAINER_STYLE}
      >
        <span aria-hidden="true" style={RUNNING_DOT_STYLE} />
        <div style={TEXT_GROUP_STYLE}>
          <span>{countLabel}</span>
          <span aria-hidden="true" style={MUTED_SPAN_STYLE}>
            {' · '}
          </span>
          <span style={MUTED_SPAN_STYLE}>{current.stepLabel}</span>
        </div>
        <button
          type="button"
          aria-label="Dismiss background action status"
          style={DISMISS_BTN_STYLE}
          onClick={() => dismissJob(current.id)}
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>
    );
  }

  const completedJobs = jobs.filter((job) => job.status === 'completed');
  if (completedJobs.length > 0) {
    const latestCompleted = completedJobs[completedJobs.length - 1];
    const stagedLabel =
      completedJobs.length === 1 ? 'Action staged' : `${completedJobs.length} actions staged`;
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="background-actions-pill"
        title={latestCompleted.title}
        style={CONTAINER_STYLE}
      >
        <CheckCircle2
          size={15}
          aria-hidden="true"
          style={{ color: 'var(--ml-color-success)', flexShrink: 0 }}
        />
        <div style={TEXT_GROUP_STYLE}>
          <span>{stagedLabel}</span>
          <span aria-hidden="true" style={MUTED_SPAN_STYLE}>
            {' · '}
          </span>
          <button
            type="button"
            style={REVIEW_BTN_STYLE}
            onClick={() => {
              setActiveTab(latestCompleted.onStagedNavigateTab);
              dismissAll();
            }}
          >
            Review on Board
          </button>
        </div>
        <button
          type="button"
          aria-label="Dismiss background action status"
          style={DISMISS_BTN_STYLE}
          onClick={dismissAll}
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>
    );
  }

  const latestFailed = jobs[jobs.length - 1];
  const failureDetail = latestFailed.errorMessage ?? latestFailed.title;
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="background-actions-pill"
      title={failureDetail}
      style={CONTAINER_STYLE}
    >
      <AlertCircle
        size={15}
        aria-hidden="true"
        style={{ color: 'var(--ml-color-danger)', flexShrink: 0 }}
      />
      <div style={TEXT_GROUP_STYLE}>
        <span>Action failed</span>
        <span aria-hidden="true" style={MUTED_SPAN_STYLE}>
          {' · '}
        </span>
        <span style={MUTED_SPAN_STYLE}>{failureDetail}</span>
      </div>
      <button
        type="button"
        aria-label="Dismiss background action status"
        style={DISMISS_BTN_STYLE}
        onClick={() => dismissJob(latestFailed.id)}
      >
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

export default BackgroundActionsPill;
