import { useCallback, useEffect, useState } from 'react';

/**
 * `?task=<id>` deep links: the finish notice of a background task points at
 * `/dashboard?task=<id>` (phil-job-worker `planAgentTaskNotice`). Read and cleared the same way
 * `FocusedWorkItemSheet` reads `?workItem=`: straight from `window.location`, so the link works
 * on every dashboard tab without the router, and closing the view strips only this one param.
 */

export const TASK_PARAM = 'task';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A task id from a link, or null. Accepts the `agent:<id>` run key too; anything else is ignored. */
export function cleanTaskId(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const id = raw.trim().replace(/^agent:/, '');
  return UUID.test(id) ? id.toLowerCase() : null;
}

export function readTaskParam(): string | null {
  if (typeof window === 'undefined') return null;
  return cleanTaskId(new URLSearchParams(window.location.search).get(TASK_PARAM));
}

export function stripTaskParam(): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has(TASK_PARAM)) return;
  url.searchParams.delete(TASK_PARAM);
  const qs = url.searchParams.toString();
  window.history.replaceState(
    window.history.state,
    '',
    `${url.pathname}${qs ? `?${qs}` : ''}${url.hash}`,
  );
}

/** The task id in the URL, kept in step with back and forward, and a close that clears it. */
export function useTaskParam(): { taskId: string | null; close: () => void } {
  const [taskId, setTaskId] = useState<string | null>(() => readTaskParam());

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const sync = (): void => setTaskId(readTaskParam());
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  const close = useCallback(() => {
    setTaskId(null);
    stripTaskParam();
  }, []);

  return { taskId, close };
}
