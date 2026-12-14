import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { isPhilLamExecuteAutoSafeEnabled } from '../constants/philLamFlags';
import type { LamExecutionReceiptV2 } from '../lam/executor/taskActionRunnerDeps';
import type { PhilMessage } from '../types';

type Runner = (
  taskActions: unknown[],
  assistantRunId: string | null,
  taskStateId: string | null,
) => Promise<LamExecutionReceiptV2 | null>;

type Params = {
  messages: PhilMessage[];
  setMessages: Dispatch<SetStateAction<PhilMessage[]>>;
  runAutoSafeOnly: Runner;
  runNavigateOnly: Runner;
};

/**
 * After each tactical assistant message, run the staged steps this client is
 * allowed to run.
 *
 * The auto-safe flag now selects the BREADTH, not whether anything runs at all.
 * It previously returned on line one when unset, which is the default in
 * production, so a staged navigation never executed and Phil's "Taking you to
 * Finance, Overview" was always a promise the runtime dropped. Navigation is
 * the unflagged floor (`runNavigateOnly`); the flag widens it to every
 * {@link isAutoSafeTaskAction} step, which additionally covers `fetch_context`.
 */
export function usePhilLamAutoExecute({
  messages,
  setMessages,
  runAutoSafeOnly,
  runNavigateOnly,
}: Params): void {
  const processedRunIdsRef = useRef(new Set<string>());

  useEffect(() => {
    const run = isPhilLamExecuteAutoSafeEnabled() ? runAutoSafeOnly : runNavigateOnly;

    const last = messages[messages.length - 1];
    if (!last || last.role !== 'assistant') return;
    const runId =
      typeof last.assistantRunId === 'string' && last.assistantRunId.trim()
        ? last.assistantRunId.trim()
        : null;
    if (!runId || processedRunIdsRef.current.has(runId)) return;
    if (last.lamExecution != null) {
      processedRunIdsRef.current.add(runId);
      return;
    }

    const raw = last.taskActions;
    if (!Array.isArray(raw) || raw.length === 0) return;

    processedRunIdsRef.current.add(runId);

    const taskStateId =
      typeof last.taskStateId === 'string' && last.taskStateId.trim() ? last.taskStateId : null;

    void (async () => {
      const receipt = await run(raw, runId, taskStateId);
      if (!receipt) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.role === 'assistant' && m.assistantRunId === runId
            ? { ...m, lamExecution: receipt }
            : m,
        ),
      );
    })();
  }, [messages, runAutoSafeOnly, runNavigateOnly, setMessages]);
}
