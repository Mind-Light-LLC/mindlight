/**
 * Lazy runtime controller for in-place "Build with Phil" custom chart cards on
 * workspace card grids: hydrates saved cards, enforces role/detail clearance,
 * composes drafts in-place across 3 stages, saves to viewCardsApi, and updates scope/sharing.
 */
import type { InstalledViewCard } from '@api/domains/widgets/viewCardsApi';
import { checkPublicShareClearance } from '@lib/viewSpec';
import { addCard } from './cardLayout';
import type { CardModule } from './cardModule';
import type { CardViewer } from './cardVisibility';
import { stripDraftItems } from './customViewLoader';
import {
  cardPageToTab,
  createDevelopingViewEntry,
  createDraftReviewViewEntry,
  createInstalledTaskEntry,
  createInstalledViewEntry,
  createTaskCardEntry,
  draftCardKey,
  installedCardToRenderDescriptor,
} from './customViewAdapter';
import {
  composeWidgetProposal,
  hydrateCustomViewPage,
  precheckDraftPrompt,
  saveCustomDraftCard,
  toggleInstalledCardShare,
  updateInstalledCardScope,
  type DraftRecord,
} from './customViewCompose';
import {
  createTaskActionsController,
  hydrateCustomTaskCards,
  runComposePipeline,
  saveCustomTaskDraft,
  type InstalledTaskCard,
} from './customTaskCompose';
import { loadCustomViewSnapshot } from './customViewSnapshots';
import { taskDatasetForDescriptor, verifyCustomTaskDraft } from './viewEvaluator';
import type { CardCatalog, CardLayout, CardPage } from './gridTypes';
import type { ViewDatasetKind, ViewMarkKind, WorkspaceViewDataSnapshot } from './viewNormalize';

export interface CustomViewGridEntry {
  readonly key: string;
  readonly isDraft: boolean;
  readonly module: CardModule;
}
export interface CustomViewPageState {
  readonly buildEnabled: boolean;
  readonly entries: readonly CustomViewGridEntry[];
  readonly notice: string | null;
}
export interface CustomViewControllerHooks {
  readonly onStateChange: (next: CustomViewPageState) => void;
  readonly onDraftSaved: (
    draftKey: string,
    savedKey: string,
    savedEntry: CustomViewGridEntry,
  ) => void;
  readonly onCardRemoved?: (removedKey: string) => void;
  readonly onAnnounce: (message: string) => void;
}
export interface CustomViewPageController {
  readonly hydrate: () => Promise<void>;
  readonly startDraft: (prompt: string) => Promise<void>;
  readonly dispose: () => void;
}

const draftTaskEntry = (
  d: DraftRecord,
  page: CardPage,
  onTestOutput: () => void,
  onConfirmSave: () => void,
  onDiscardDraft: () => void,
) =>
  createTaskCardEntry({
    key: d.key,
    page,
    dataset: taskDatasetForDescriptor(d.taskDescriptor!, d.taskDescriptor!.tab),
    sentence: d.explanation?.trim() || d.taskDescriptor!.summary,
    taskProps: {
      mode: 'draft',
      descriptor: d.taskDescriptor!,
      explanation: d.explanation,
      testOutput: d.testOutput,
      saving: d.saving,
      error: d.saveError,
      onTestOutput,
      onConfirmSave,
      onDiscardDraft,
    },
  });

/** Creates the in-place "Build with Phil" runtime controller for one workspace card page. */
export function createCustomViewPageController(args: {
  readonly nonprofitId: string;
  readonly pageId: string | null;
  readonly page: CardPage;
  readonly viewer: CardViewer;
  readonly hooks: CustomViewControllerHooks;
}): CustomViewPageController {
  const { nonprofitId, pageId, page, viewer, hooks } = args;
  const tab = cardPageToTab(page);
  const canLead = checkPublicShareClearance(viewer).allowed;
  let disposed = false,
    seq = 0,
    buildEnabled = false,
    orgVerified = false;
  let notice: string | null = null;
  let installedCards: InstalledViewCard[] = [];
  let installedTasks: InstalledTaskCard[] = [];
  let drafts: DraftRecord[] = [];
  const snapshots = new Map<ViewDatasetKind, Partial<WorkspaceViewDataSnapshot>>();
  const markOverrides = new Map<string, ViewMarkKind>();
  const cancelledDrafts = new Set<string>();

  const patchDraft = (k: string, p: Partial<DraftRecord>) => {
    drafts = drafts.map((d) => (d.key === k ? { ...d, ...p } : d));
  };
  let emit = () => {};
  const taskActions = createTaskActionsController({
    isDisposed: () => disposed,
    updateTasks: (fn) => {
      installedTasks = fn(installedTasks);
    },
    onCardRemoved: (k) => hooks.onCardRemoved?.(k),
    announce: hooks.onAnnounce,
    emit: () => emit(),
  });
  const snapshotFor = (ds: ViewDatasetKind) => snapshots.get(ds) ?? {};
  const ensureSnapshot = async (ds: ViewDatasetKind) => {
    if (!snapshots.has(ds)) snapshots.set(ds, await loadCustomViewSnapshot(nonprofitId, ds));
  };
  const buildInstalled = (item: InstalledViewCard): CustomViewGridEntry => {
    const base = installedCardToRenderDescriptor(item);
    const mark = markOverrides.get(item.cardKey) ?? base.mark;
    return createInstalledViewEntry({
      key: item.cardKey,
      page,
      descriptor: mark === base.mark ? base : { ...base, mark },
      snapshot: snapshotFor(base.dataset),
      viewerScope: item.viewerScope,
      sharedPublicly: item.shared,
      canLead,
      orgVerified,
      onChangeMark: (m) => {
        markOverrides.set(item.cardKey, m);
        emit();
      },
      onChangeViewerScope: (s) =>
        void mutate(
          () => updateInstalledCardScope(nonprofitId, item.installId, s),
          () => {
            installedCards = installedCards.map((c) =>
              c.installId === item.installId ? { ...c, viewerScope: s } : c,
            );
          },
        ),
      onToggleShare: (shared) =>
        void mutate(
          () => toggleInstalledCardShare(viewer, nonprofitId, item.templateId, shared),
          () => {
            installedCards = installedCards.map((c) =>
              c.templateId === item.templateId ? { ...c, shared } : c,
            );
          },
        ),
    });
  };
  emit = () => {
    if (disposed) return;
    const toDraftEntry = (d: DraftRecord): CustomViewGridEntry => {
      if (d.status !== 'developing' && d.kind === 'task' && d.taskDescriptor) {
        return draftTaskEntry(
          d,
          page,
          () => void testTaskDraft(d.key),
          () => void confirmSaveDraft(d.key),
          () => removeDraft(d.key, false),
        );
      }
      return d.status === 'developing'
        ? createDevelopingViewEntry({
            key: d.key,
            page,
            prompt: d.prompt,
            dataset: d.dataset,
            span: d.span,
            stage: d.stage,
            explanation: d.explanation,
            verificationDetail: d.verificationDetail,
            errorMessage: d.errorMessage,
            onRetry: () => void retryDraft(d.key),
            onCancel: () => removeDraft(d.key, true),
          })
        : createDraftReviewViewEntry({
            key: d.key,
            page,
            descriptor: d.descriptor!,
            snapshot: snapshotFor(d.descriptor!.dataset),
            viewerScope: d.viewerScope,
            canLead,
            orgVerified,
            saving: d.saving,
            onConfirmSave: () => void confirmSaveDraft(d.key),
            onDiscardDraft: () => removeDraft(d.key, false),
            onChangeMark: (mark) => {
              drafts = drafts.map((x) =>
                x.key === d.key && x.descriptor
                  ? { ...x, descriptor: { ...x.descriptor, mark } }
                  : x,
              );
              emit();
            },
            onChangeViewerScope: (viewerScope) => {
              patchDraft(d.key, { viewerScope });
              emit();
            },
          });
    };
    hooks.onStateChange({
      buildEnabled,
      entries: [
        ...installedCards.map(buildInstalled),
        ...installedTasks.map((t) => createInstalledTaskEntry(t, page, taskActions)),
        ...drafts.map(toDraftEntry),
      ],
      notice,
    });
  };
  const removeDraft = (key: string, cancelled: boolean) => {
    if (cancelled) cancelledDrafts.add(key);
    drafts = drafts.filter((d) => d.key !== key);
    hooks.onAnnounce(cancelled ? 'Card draft cancelled.' : 'Card draft discarded.');
    emit();
  };
  const mutate = async (run: () => Promise<string | null>, ok: () => void) => {
    const err = await run();
    if (disposed) return;
    if (err) notice = err;
    else {
      ok();
      notice = null;
    }
    emit();
  };
  const confirmSaveDraft = async (draftKey: string) => {
    const t = drafts.find((d) => d.key === draftKey && d.status === 'ready');
    if (!t || (!t.descriptor && !t.taskDescriptor)) return;
    patchDraft(draftKey, { saving: true, saveError: null });
    emit();
    const isTask = t.kind === 'task' && Boolean(t.taskDescriptor);
    const s = isTask
      ? await saveCustomTaskDraft({
          nonprofitId,
          tab,
          pageId,
          descriptor: t.taskDescriptor!,
          provenance: t.provenance,
        })
      : await saveCustomDraftCard({
          nonprofitId,
          pageId,
          tab,
          descriptor: t.descriptor!,
          viewerScope: t.viewerScope,
          provenance: t.provenance,
        });
    if (disposed) return;
    if (s.errorMessage || !s.savedItem || !s.cardKey) {
      patchDraft(draftKey, {
        saving: false,
        ...(isTask ? { saveError: s.errorMessage ?? 'Could not save task.' } : {}),
      });
      if (!isTask) notice = s.errorMessage ?? 'The card could not be saved.';
      emit();
      return;
    }
    drafts = drafts.filter((d) => d.key !== draftKey);
    notice = null;
    if (isTask) installedTasks = [...installedTasks, s.savedItem as InstalledTaskCard];
    else installedCards = [...installedCards, s.savedItem as InstalledViewCard];
    emit();
    const entry = isTask
      ? createInstalledTaskEntry(s.savedItem as InstalledTaskCard, page, taskActions)
      : buildInstalled(s.savedItem as InstalledViewCard);
    hooks.onDraftSaved(draftKey, s.cardKey, entry);
    hooks.onAnnounce(`${entry.module.card.title} is saved to this page.`);
  };
  const testTaskDraft = async (draftKey: string) => {
    const t = drafts.find((d) => d.key === draftKey && d.kind === 'task' && d.taskDescriptor);
    if (!t?.taskDescriptor) return;
    const ds = taskDatasetForDescriptor(t.taskDescriptor, t.taskDescriptor.tab);
    await ensureSnapshot(ds);
    if (disposed) return;
    const testOutput = verifyCustomTaskDraft(t.taskDescriptor, snapshotFor(ds));
    patchDraft(draftKey, { testOutput });
    hooks.onAnnounce(testOutput.message);
    emit();
  };
  const runStages = async (key: string, prompt: string, preDataset: ViewDatasetKind) => {
    if (
      await runComposePipeline({
        viewer,
        preDataset,
        compose: () => composeWidgetProposal(nonprofitId, tab, prompt, viewer),
        isStopped: () => disposed || cancelledDrafts.has(key),
        ensureSnapshot,
        snapshotFor,
        patch: (p) => patchDraft(key, p),
        announce: hooks.onAnnounce,
        emit,
      })
    )
      notice = null;
  };
  const retryDraft = async (key: string) => {
    const t = drafts.find((d) => d.key === key);
    if (!t) return;
    patchDraft(key, {
      status: 'developing',
      stage: 'developing',
      errorMessage: null,
      explanation: null,
      verificationDetail: null,
    });
    emit();
    await runStages(key, t.prompt, t.dataset);
  };
  const hydrate = async () => {
    snapshots.clear();
    const [h, tasks] = await Promise.all([
      hydrateCustomViewPage(nonprofitId, tab, pageId),
      hydrateCustomTaskCards(nonprofitId, tab, pageId),
    ]);
    if (disposed) return;
    ({ buildEnabled, orgVerified, installedCards } = h);
    installedTasks = tasks;
    await Promise.all(
      [...new Set(installedCards.map((i) => installedCardToRenderDescriptor(i).dataset))].map(
        ensureSnapshot,
      ),
    );
    if (!disposed) emit();
  };
  const startDraft = async (raw: string) => {
    const prompt = raw.trim();
    if (!prompt) return;
    const pre = precheckDraftPrompt(prompt, tab, viewer);
    if (pre.errorMessage || !pre.dataset || !pre.span) {
      notice = pre.errorMessage ?? 'This card cannot be created.';
      hooks.onAnnounce(notice);
      emit();
      return;
    }
    const key = draftCardKey(++seq);
    const draft: DraftRecord = {
      key,
      prompt,
      status: 'developing',
      stage: 'developing',
      dataset: pre.dataset,
      span: pre.span,
      viewerScope: 'all_allowed',
      provenance: null,
    };
    drafts = [...drafts, draft];
    notice = null;
    hooks.onAnnounce('Phil is drafting your card on this page.');
    emit();
    await runStages(key, prompt, pre.dataset);
  };
  return {
    hydrate,
    startDraft,
    dispose: () => {
      disposed = true;
      taskActions.dispose();
    },
  };
}

export { V8CardTray } from './V8CardTray';

/** Places a newly saved custom card onto the persisted grid layout, dropping draft keys. */
export function commitSavedCustomCard(
  current: {
    readonly savedLayout: CardLayout;
    readonly catalog: CardCatalog;
    readonly change: (next: CardLayout) => void;
  } | null,
  savedKey: string,
  savedEntry: CustomViewGridEntry,
): void {
  if (!current) return;
  const nextCatalog = new Map(current.catalog);
  if (!nextCatalog.has(savedKey)) nextCatalog.set(savedKey, savedEntry.module.card);
  current.change(addCard(stripDraftItems(current.savedLayout), savedKey, nextCatalog));
}
