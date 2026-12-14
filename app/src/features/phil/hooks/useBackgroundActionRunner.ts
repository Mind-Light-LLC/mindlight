/**
 * Headless background action store hosted inside `WorkspacePhilSignalsProvider`.
 * Dynamically loads the stream executor only when an action is invoked.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { QueryClientContext } from '@tanstack/react-query';

export const DISPATCH_BACKGROUND_ACTION_EVENT = 'ml-dispatch-background-action';

export type BackgroundActionStatus = 'queued' | 'running' | 'completed' | 'failed';

export interface BackgroundActionRequest {
  id?: string;
  nonprofitId: string;
  title: string;
  prompt: string;
  targetTab?: string;
  onStagedNavigateTab?: string;
}

export interface BackgroundActionJob {
  id: string;
  nonprofitId: string;
  title: string;
  prompt: string;
  status: BackgroundActionStatus;
  stepLabel: string;
  summaryText: string | null;
  errorMessage: string | null;
  targetTab: string | null;
  onStagedNavigateTab: string;
  createdAt: number;
  completedAt: number | null;
}

export interface BackgroundActionRunnerState {
  jobs: BackgroundActionJob[];
  activeJobs: BackgroundActionJob[];
  runBackgroundAction: (req: BackgroundActionRequest) => string;
  dismissJob: (jobId: string) => void;
  dismissAll: () => void;
}

export interface WorkspacePhilSignalsStoreValue {
  tabSignals: Record<string, number>;
  bumpTabSignal: (modeKey: string, delta?: number) => void;
  clearTabSignal: (modeKey: string) => void;
  clearAll: () => void;
  runner: BackgroundActionRunnerState;
}

export const WorkspacePhilSignalsStoreContext =
  createContext<WorkspacePhilSignalsStoreValue | null>(null);

let seq = 0;
const noop = () => {};
const nextId = () => `bg-action-${Date.now()}-${++seq}`;

export function dispatchWorkspaceBackgroundAction(req: BackgroundActionRequest): string {
  const id = req.id?.trim() || nextId();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<BackgroundActionRequest>(DISPATCH_BACKGROUND_ACTION_EVENT, {
        detail: { ...req, id },
      }),
    );
  }
  return id;
}

export function useBackgroundActionStore(options: {
  nonprofitId: string | null;
  bumpTabSignal: (modeKey: string, delta?: number) => void;
}): BackgroundActionRunnerState {
  const { nonprofitId, bumpTabSignal } = options;
  const [jobs, setJobs] = useState<BackgroundActionJob[]>([]);
  const queryClient = useContext(QueryClientContext);
  const ref = useRef({
    ctrl: new Map<string, AbortController>(),
    dismissed: new Set<string>(),
    nonprofitId,
    bumpTabSignal,
    queryClient,
  });
  ref.current.nonprofitId = nonprofitId;
  ref.current.bumpTabSignal = bumpTabSignal;
  ref.current.queryClient = queryClient;

  useEffect(() => {
    setJobs([]);
    const { ctrl, dismissed } = ref.current;
    return () => {
      ctrl.forEach((c) => c.abort());
      ctrl.clear();
      dismissed.clear();
    };
  }, [nonprofitId]);

  const runBackgroundAction = useCallback((req: BackgroundActionRequest): string => {
    const id = req.id?.trim() || nextId();
    const t = ref.current;
    if (t.ctrl.has(id)) return id;

    const orgId = (req.nonprofitId || t.nonprofitId || '').trim();
    const prompt = req.prompt.trim();
    const now = Date.now();
    const err = !orgId
      ? 'Missing organization context.'
      : !prompt
        ? 'Missing action prompt.'
        : null;
    t.dismissed.delete(id);

    const job: BackgroundActionJob = {
      id,
      nonprofitId: orgId,
      title: req.title.trim() || 'Workspace action',
      prompt,
      status: err ? 'failed' : 'running',
      stepLabel: err ? 'Failed' : 'Reading workspace records...',
      summaryText: null,
      errorMessage: err,
      targetTab: req.targetTab?.trim() || null,
      onStagedNavigateTab: req.onStagedNavigateTab?.trim() || 'team:board',
      createdAt: now,
      completedAt: err ? now : null,
    };
    setJobs((prev) => [...prev.filter((j) => j.id !== id), job]);
    if (err) return id;

    const controller = new AbortController();
    t.ctrl.set(id, controller);
    // eslint-disable-next-line no-restricted-syntax -- lazy executor keeps stream logic out of eager shell chunk
    void import('../components/BackgroundActionsPill')
      .then((m) =>
        m.executeBackgroundActionTurn({
          job,
          signal: controller.signal,
          updateJob: (jobId, patch) => {
            if (!t.dismissed.has(jobId)) {
              setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, ...patch } : j)));
            }
          },
          getDeps: () => t,
        }),
      )
      .finally(() => t.ctrl.delete(id));
    return id;
  }, []);

  useEffect(() => {
    const onEvt = (e: Event) => {
      const d = (e as CustomEvent<BackgroundActionRequest | undefined>).detail;
      const np = ref.current.nonprofitId;
      if (d && (!np || !d.nonprofitId || d.nonprofitId === np)) runBackgroundAction(d);
    };
    window.addEventListener(DISPATCH_BACKGROUND_ACTION_EVENT, onEvt);
    return () => window.removeEventListener(DISPATCH_BACKGROUND_ACTION_EVENT, onEvt);
  }, [runBackgroundAction]);

  const dismissJob = useCallback((jobId: string) => {
    ref.current.dismissed.add(jobId);
    setJobs((prev) => prev.filter((j) => j.id !== jobId));
  }, []);

  const dismissAll = useCallback(() => {
    setJobs((prev) => {
      prev.forEach((j) => ref.current.dismissed.add(j.id));
      return [];
    });
  }, []);

  return useMemo(
    () => ({
      jobs,
      activeJobs: jobs.filter((j) => j.status === 'queued' || j.status === 'running'),
      runBackgroundAction,
      dismissJob,
      dismissAll,
    }),
    [jobs, runBackgroundAction, dismissJob, dismissAll],
  );
}

const FALLBACK_RUNNER: BackgroundActionRunnerState = {
  jobs: [],
  activeJobs: [],
  runBackgroundAction: dispatchWorkspaceBackgroundAction,
  dismissJob: noop,
  dismissAll: noop,
};

export function useBackgroundActionRunner(): BackgroundActionRunnerState {
  return useContext(WorkspacePhilSignalsStoreContext)?.runner ?? FALLBACK_RUNNER;
}
