/** Hydration, persistence, execution, staged pipeline, and authority actions for task cards. */
import { widgetCreationApi, type WidgetProposalProvenance } from '@api/domains/taskBank';
import { taskRunNowApi } from '@api/domains/widgets/taskRunNow';
import { taskRunsApi } from '@api/domains/widgets/taskRunsApi';
import { widgetLayoutApi } from '@api/domains/widgets/widgetLayoutApi';
import type {
  WidgetInstall,
  WidgetLevel,
  WidgetRunSummary,
} from '@api/domains/widgets/widgetTypes';
import {
  toTaskCardKey,
  type DynamicTaskCardKey,
  type WorkspaceCardTab,
} from '@api/domains/widgets/workspaceCardCatalog';
import { checkViewCreationClearance } from '@lib/viewSpec';
import type { TaskDescriptorV1, WidgetTrigger } from '@lib/widgetDescriptorV1';
import { whenItRuns } from '../widgetCopy';
import type { CardViewer } from './cardVisibility';
import type { ComposeProposalResult, DraftRecord } from './customViewCompose';
import {
  compileCustomView,
  taskDatasetForDescriptor,
  verifyCustomTaskDraft,
} from './viewEvaluator';
import type { ViewDatasetKind, WorkspaceViewDataSnapshot } from './viewNormalize';

export interface InstalledTaskCard {
  readonly installId: string;
  readonly cardKey: DynamicTaskCardKey;
  readonly templateId: string;
  readonly tab: WorkspaceCardTab;
  readonly pageId: string | null;
  readonly title: string;
  readonly summary: string;
  readonly level: WidgetLevel;
  readonly units: number;
  readonly schedule: string | null;
  readonly descriptor: TaskDescriptorV1 | null;
  readonly latestRun: WidgetRunSummary | null;
}

const TABS = new Set(['programs', 'grants', 'donors', 'financials']);

export function humanizeTaskTrigger(schedule: string | null, trigger: WidgetTrigger | null) {
  const p = whenItRuns(schedule, trigger);
  return p.startsWith('when ') ? `W${p.slice(1)}` : `Runs ${p}`;
}

export function normalizeTaskDescriptorTab(
  d: TaskDescriptorV1,
  fb: WorkspaceCardTab,
): TaskDescriptorV1 {
  if (TABS.has(d.tab)) return d;
  if (TABS.has(fb)) return { ...d, tab: fb as 'programs' | 'grants' | 'donors' | 'financials' };
  const s = [...d.actions, ...d.reads, d.summary].join(' ').toLowerCase();
  const tab = /donor|gift/.test(s)
    ? 'donors'
    : /financ|budget|fund/.test(s)
      ? 'financials'
      : /program|event/.test(s)
        ? 'programs'
        : 'grants';
  return { ...d, tab };
}

const toCard = (
  i: WidgetInstall,
  runs: Readonly<Record<string, WidgetRunSummary | null>> = {},
): InstalledTaskCard => {
  const d = i.descriptor?.kind === 'task' ? i.descriptor : null;
  return {
    installId: i.id,
    cardKey: toTaskCardKey(i.id),
    templateId: i.templateId,
    tab: (i.tab === 'home' || TABS.has(i.tab) ? i.tab : 'grants') as WorkspaceCardTab,
    pageId: i.pageId ?? null,
    title: d?.title ?? i.name,
    summary: d?.summary ?? 'Automated workspace task built with Phil.',
    level: i.level,
    units: d?.units ?? 1,
    schedule: i.schedule,
    descriptor: d,
    latestRun: runs[i.id] ?? null,
  };
};

export async function hydrateCustomTaskCards(
  nonprofitId: string,
  tab: WorkspaceCardTab,
  pageId: string | null,
) {
  if (typeof widgetLayoutApi?.listForPage !== 'function') return [];
  const res = await widgetLayoutApi.listForPage(nonprofitId, tab, pageId).catch(() => null);
  const tasks =
    res && !res.error && Array.isArray(res.data) ? res.data.filter((x) => x.kind === 'task') : [];
  if (!tasks.length) return [];
  const runsRes =
    typeof taskRunsApi?.latestForInstalls === 'function'
      ? await taskRunsApi.latestForInstalls(tasks.map((i) => i.id)).catch(() => null)
      : null;
  return tasks.map((i) => toCard(i, runsRes && !runsRes.error && runsRes.data ? runsRes.data : {}));
}

export async function saveCustomTaskDraft(args: {
  nonprofitId: string;
  tab: WorkspaceCardTab;
  pageId: string | null;
  descriptor: TaskDescriptorV1;
  provenance: WidgetProposalProvenance | null;
}) {
  if (typeof widgetCreationApi?.create !== 'function')
    return { errorMessage: 'Task saving is not available right now.' };
  if (!args.provenance)
    return { errorMessage: 'Proposal provenance is missing. Try drafting this task again.' };
  const created = await widgetCreationApi
    .create({
      nonprofitId: args.nonprofitId,
      descriptor: normalizeTaskDescriptorTab(args.descriptor, args.tab),
      provenance: args.provenance,
    })
    .catch(() => null);
  if (!created || created.error || !created.data)
    return { errorMessage: created?.error?.message || 'The task template could not be saved.' };
  const placed =
    typeof widgetLayoutApi?.installOnPage === 'function'
      ? await widgetLayoutApi
          .installOnPage(
            args.nonprofitId,
            created.data.templateId,
            args.tab,
            args.pageId,
            'suggest',
          )
          .catch(() => null)
      : null;
  if (!placed || placed.error || !placed.data)
    return {
      errorMessage: placed?.error?.message || 'The task could not be placed on this page.',
    };
  const savedItem = toCard(placed.data);
  return { cardKey: savedItem.cardKey, savedItem, errorMessage: null };
}

export async function runComposePipeline(ctx: {
  viewer: CardViewer;
  preDataset: ViewDatasetKind;
  compose: () => Promise<ComposeProposalResult>;
  isStopped: () => boolean;
  ensureSnapshot: (ds: ViewDatasetKind) => Promise<void>;
  snapshotFor: (ds: ViewDatasetKind) => Partial<WorkspaceViewDataSnapshot>;
  patch: (p: Partial<DraftRecord>) => void;
  announce: (m: string) => void;
  emit: () => void;
}): Promise<boolean> {
  const step = (p: Partial<DraftRecord>) => {
    ctx.patch(p);
    ctx.emit();
  };
  const fail = (msg: string) => {
    step({ status: 'developing', stage: 'error', errorMessage: msg, saving: false });
    ctx.announce(msg);
    return false;
  };
  const [res] = await Promise.all([
    ctx.compose(),
    ctx.ensureSnapshot(ctx.preDataset).catch(() => undefined),
  ]);
  if (ctx.isStopped()) return false;
  if (!res.ok) return fail('errorMessage' in res ? res.errorMessage : 'Could not draft card.');
  const ds =
    res.kind === 'task'
      ? taskDatasetForDescriptor(res.descriptor, res.descriptor.tab)
      : res.descriptor.dataset;
  step({
    status: 'developing',
    stage: 'compiling',
    kind: res.kind,
    explanation: res.explanation,
    dataset: ds,
    provenance: res.provenance,
    errorMessage: null,
    ...(res.kind === 'view'
      ? { descriptor: res.descriptor, span: res.descriptor.span ?? 'wide' }
      : { taskDescriptor: res.descriptor, span: 'wide' }),
  });
  await ctx.ensureSnapshot(ds).catch(() => undefined);
  if (ctx.isStopped()) return false;
  step({
    stage: 'verifying',
    verificationDetail:
      res.kind === 'task' ? 'Verifying task actions and records' : 'Checking compiled output',
  });
  const snap = ctx.snapshotFor(ds);
  if (res.kind === 'task') {
    const v = verifyCustomTaskDraft(res.descriptor, snap);
    if (!v.ok) return fail(v.message);
    ctx.patch({ status: 'ready', verificationDetail: v.message, testOutput: v });
  } else {
    const clr = checkViewCreationClearance(res.descriptor, ctx.viewer);
    const c = compileCustomView(res.descriptor, clr.allowed ? clr.visibility : 'summary', snap);
    if (!c.ok) return fail('errorMessage' in c ? c.errorMessage : 'Could not verify card output.');
    ctx.patch({ status: 'ready', verificationDetail: c.verificationLabel });
  }
  ctx.announce(`${res.descriptor.title} is ready to review on this page.`);
  ctx.emit();
  return true;
}

type ApiRes = { error?: string | { message?: string } | null; data?: unknown };
type Deps = {
  isDisposed: () => boolean;
  updateTasks: (fn: (prev: InstalledTaskCard[]) => InstalledTaskCard[]) => void;
  onCardRemoved: (cardKey: string) => void;
  announce: (msg: string) => void;
  emit: () => void;
};

async function pollTaskRun(id: string, token: number, polls: Map<string, number>, d: Deps) {
  if (typeof taskRunsApi?.latestForInstalls !== 'function') return;
  for (let i = 0; i < 5; i++) {
    await new Promise((r) => setTimeout(r, 1200));
    if (d.isDisposed() || polls.get(id) !== token) return;
    const res = await taskRunsApi.latestForInstalls([id]).catch(() => null);
    if (d.isDisposed() || polls.get(id) !== token) return;
    if (!res || res.error) {
      d.announce(res?.error?.message || 'Could not refresh task status.');
      return;
    }
    const run = res.data?.[id];
    if (run) {
      d.updateTasks((p) => p.map((t) => (t.installId === id ? { ...t, latestRun: run } : t)));
      d.emit();
      if (run.status !== 'queued' && run.status !== 'running') return;
    }
  }
}

export function createTaskActionsController(deps: Deps) {
  const pending = new Map<string, 'run' | 'level' | 'remove'>();
  const errors = new Map<string, string>();
  const polls = new Map<string, number>();
  const act = async (
    k: 'run' | 'level' | 'remove',
    id: string,
    call: (() => Promise<ApiRes>) | null,
    fb: string,
    onOk: () => void,
  ) => {
    pending.set(id, k);
    errors.delete(id);
    deps.emit();
    const r = call ? await call().catch(() => null) : null;
    if (deps.isDisposed()) return;
    pending.delete(id);
    const err =
      !r || r.error || (k === 'level' && !r.data)
        ? typeof r?.error === 'string'
          ? r.error
          : (r?.error as { message?: string } | null)?.message || fb
        : null;
    if (err) {
      errors.set(id, err);
      deps.announce(err);
    } else onOk();
    deps.emit();
  };
  const fnCall = <A extends unknown[]>(
    fn: ((...args: A) => Promise<ApiRes>) | undefined,
    ...args: A
  ) => (typeof fn === 'function' ? () => fn(...args) : null);
  const upLevel = (id: string, level: WidgetLevel) => {
    deps.updateTasks((p) => p.map((t) => (t.installId === id ? { ...t, level } : t)));
    deps.announce(`Task authority updated to ${level}.`);
  };
  const onRun = (id: string) => {
    deps.announce('Phil started this task.');
    const token = (polls.get(id) ?? 0) + 1;
    polls.set(id, token);
    void pollTaskRun(id, token, polls, deps);
  };
  const onRemove = (id: string) => {
    polls.delete(id);
    deps.updateTasks((p) => p.filter((t) => t.installId !== id));
    deps.onCardRemoved(toTaskCardKey(id));
    deps.announce('Task card removed.');
  };
  return {
    pendingOf: (id: string) => pending.get(id) ?? null,
    errorFor: (id: string) => errors.get(id) ?? null,
    runNow: (id: string) =>
      act('run', id, fnCall(taskRunNowApi?.runNow, id), 'Run now is not available right now.', () =>
        onRun(id),
      ),
    setLevel: (id: string, lvl: WidgetLevel) =>
      act(
        'level',
        id,
        fnCall(widgetLayoutApi?.setLevel, id, lvl),
        'Could not update task authority.',
        () => upLevel(id, lvl),
      ),
    remove: (id: string) =>
      act('remove', id, fnCall(widgetLayoutApi?.remove, id), 'Could not remove task card.', () =>
        onRemove(id),
      ),
    dispose: () => polls.clear(),
  };
}
