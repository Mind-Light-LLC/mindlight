import { useCallback, useState, type ReactNode } from 'react';
import { useInRouterContext, useNavigate } from 'react-router';
import { startAgentTask } from '@api/domains/agentTaskStart';
import type {
  PhilV3BackgroundTaskBlock,
  PhilV3BackgroundTaskChannel,
} from '@/types/philV3Envelope';
import { proposalKey, stepLabels } from './backgroundTaskModel';

/**
 * Wiring the card and the tray share: following a path inside or outside the router, and the
 * Start call with the memory of which proposal became which task.
 */

export type FollowPath = (path: string) => void;

function load(path: string) {
  window.location.assign(path);
}

function RoutedFollow({ children }: { children: (follow: FollowPath) => ReactNode }) {
  const navigate = useNavigate();
  return <>{children(navigate)}</>;
}

/**
 * The chat also renders outside a router (the landing page's embedded workspace), where a link
 * becomes a plain page load. Same split as the inbox door.
 */
export function WithFollowPath({ children }: { children: (follow: FollowPath) => ReactNode }) {
  return useInRouterContext() ? <RoutedFollow>{children}</RoutedFollow> : <>{children(load)}</>;
}

const STARTS_KEY = 'ml-agent-task-starts';
const STARTS_MAX = 50;

function readStarts(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STARTS_KEY) ?? '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === 'string') out[key] = value;
    }
    return out;
  } catch {
    return {};
  }
}

/** The task a proposal already started in this browser, so a reload shows progress, not Start. */
export function readStartedTask(key: string): string | null {
  return readStarts()[key] ?? null;
}

export function rememberStartedTask(key: string, taskId: string): void {
  try {
    const entries = Object.entries(readStarts()).filter(([k]) => k !== key);
    entries.push([key, taskId]);
    const kept = Object.fromEntries(entries.slice(-STARTS_MAX));
    window.localStorage.setItem(STARTS_KEY, JSON.stringify(kept));
  } catch {
    // Storage full or blocked: the card still shows progress until the chat is reloaded.
  }
}

export interface BackgroundTaskStart {
  taskId: string | null;
  starting: boolean;
  error: string | null;
  /** `channels` are notice channel names; the Inbox is always added. */
  start: (channels: PhilV3BackgroundTaskChannel[]) => Promise<void>;
}

export function useBackgroundTaskStart(
  block: PhilV3BackgroundTaskBlock,
  nonprofitId: string,
): BackgroundTaskStart {
  const key = proposalKey(block);
  const [taskId, setTaskId] = useState<string | null>(
    () => block.taskId?.trim() || readStartedTask(key),
  );
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = useCallback(
    async (channels: PhilV3BackgroundTaskChannel[]) => {
      if (starting || taskId) return;
      setStarting(true);
      setError(null);
      const result = await startAgentTask({
        nonprofitId,
        title: block.title,
        kind: block.taskKind,
        steps: stepLabels(block),
        // The Start endpoint requires a whole number of at least 1 minute.
        estimatedMinutes: Math.max(1, Math.round(block.estimatedMinutes)),
        instructions: block.instructions ?? '',
        allowedActions: block.allowedActions ?? [],
        notify: ['inbox', ...channels],
        clientKey: key,
      });
      setStarting(false);
      if (result.taskId) {
        rememberStartedTask(key, result.taskId);
        setTaskId(result.taskId);
      } else {
        setError(result.error);
      }
    },
    [block, key, nonprofitId, starting, taskId],
  );

  return { taskId, starting, error, start };
}
