/* eslint-disable no-restricted-syntax -- Lazy-load WidgetBuilderDrawer so its
   builder form, review panel, and catalog do not bloat the shared workspace
   overview chunk until a teammate clicks "Build with Phil". */
import { lazy, Suspense, useCallback, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { taskRunNowApi, widgetLayoutApi, widgetLibraryApi } from '@api';
import { useToast } from '@components/ui/Toast';
import { accentForTab } from '@features/phil';
import type { SaveWidgetInput } from '@features/widget-builder';
import { WorkspacePageShell } from '@features/workspace-pages';

const LazyWidgetBuilderDrawer = lazy(async () => ({
  default: (await import('@features/widget-builder')).WidgetBuilderDrawer,
}));
import { isWidgetWorkspace, LAYOUT_TAB, WORKSPACE_LABEL } from './widgetAdapter';
import {
  proposeWidgetWithPhil,
  resolveWidgetPlanMeta,
  saveBuiltWidget,
} from './widgetComposeClient';
import { WidgetLevelActionsContext } from './TaskWidgetCard';
import { WidgetGrid } from './WidgetGrid';
import { WidgetLibrary, type WidgetLibraryState } from './WidgetLibrary';
import { WorkflowWorkPanel } from './WorkflowWorkPanel';
import { WORKFLOW_CATALOG, workflowFor } from './workflowCatalog';
import {
  useWorkspacePages,
  useWorkspaceWidgets,
  useWidgetLevelActions,
} from './useWorkspaceWidgets';
import type { WidgetDestination } from './useWorkspaceWidgets';
import type { WidgetWorkspace } from './widgetTypes';

export interface RunNowOutcome {
  error: string | null;
}
export interface WorkspaceWidgetsProps {
  workspace: string;
  nonprofitId: string;
  planType?: string | null;
  includedUnits?: number | null;
  planName?: string | null;
  programs?: readonly WidgetDestination[];
  workflowKey?: string | null;
  workflowContent?: ReactNode;
  onOpenWorkflow?: (key: string) => void;
  onCloseWorkflow?: () => void;
  onBuild?: () => void;
  runNow?: (installId: string) => Promise<RunNowOutcome>;
}
export function WorkspaceWidgets({ workspace, ...rest }: WorkspaceWidgetsProps) {
  if (!isWidgetWorkspace(workspace)) return null;
  return <ActiveWorkspaceWidgets workspace={workspace} {...rest} />;
}
function ActiveWorkspaceWidgets({
  workspace,
  nonprofitId,
  planType = null,
  includedUnits,
  planName,
  programs,
  workflowKey,
  workflowContent,
  onOpenWorkflow,
  onCloseWorkflow,
  onBuild,
  runNow = taskRunNowApi.runNow,
}: Omit<WorkspaceWidgetsProps, 'workspace'> & { workspace: WidgetWorkspace }) {
  const enabled = nonprofitId.trim().length > 0;
  const planMeta = useMemo(
    () => resolveWidgetPlanMeta(planType, includedUnits, planName),
    [includedUnits, planName, planType],
  );
  const [selectedPageId, setSelectedPageId] = useState<string | null>(null);
  const { state, allowance, refetch } = useWorkspaceWidgets(nonprofitId, workspace, enabled, {
    includedUnits: planMeta.includedUnits,
    planName: planMeta.planLabel || null,
    pageId: selectedPageId,
  });
  const pagesCtrl = useWorkspacePages(
    nonprofitId,
    workspace,
    enabled,
    state,
    selectedPageId,
    setSelectedPageId,
  );
  const queryClient = useQueryClient();
  const toast = useToast();
  const [pending, setPending] = useState<ReadonlySet<string>>(() => new Set());
  const { pendingLevel, onSetLevel } = useWidgetLevelActions(planMeta, refetch, toast);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [removingIds, setRemovingIds] = useState<ReadonlySet<string>>(() => new Set());
  const catalog = useQuery({
    queryKey: ['workspace', nonprofitId, 'widgetLibrary', workspace],
    queryFn: async () => {
      const result = await widgetLibraryApi.listForWorkspace(nonprofitId, workspace);
      if (result.error) throw result.error;
      if (!result.data) throw new Error('The widget library returned no data.');
      return result.data;
    },
    enabled: enabled && libraryOpen,
    retry: 1,
  });
  const onAddWidget = useCallback(
    async (templateId: string) => {
      setAddingId(templateId);
      try {
        const tab = LAYOUT_TAB[workspace];
        const result =
          selectedPageId !== null && typeof widgetLayoutApi.installOnPage === 'function'
            ? await widgetLayoutApi.installOnPage(nonprofitId, templateId, tab, selectedPageId)
            : await widgetLayoutApi.install(nonprofitId, templateId, tab);
        if (result.error) toast.error(`The widget could not be added: ${result.error.message}`);
        else {
          toast.success('Widget added to this page.');
          refetch();
          setLibraryOpen(false);
        }
      } catch {
        toast.error('The widget could not be added. Nothing was changed.');
      } finally {
        setAddingId(null);
      }
    },
    [nonprofitId, refetch, selectedPageId, toast, workspace],
  );
  const onRemoveWidget = useCallback(
    async (installId: string) => {
      setRemovingIds((current) => new Set(current).add(installId));
      try {
        const result = await widgetLayoutApi.remove(installId);
        if (result.error) toast.error(`The widget could not be removed: ${result.error.message}`);
        else {
          toast.success('Widget removed from this page.');
          refetch();
        }
      } catch {
        toast.error('The widget could not be removed. Nothing was changed.');
      } finally {
        setRemovingIds((current) => {
          const next = new Set(current);
          next.delete(installId);
          return next;
        });
      }
    },
    [refetch, toast],
  );
  const onRunNow = useCallback(
    async (installId: string) => {
      if (!runNow) return;
      if (state.status === 'ready') {
        const target = state.widgets.find((w) => w.installId === installId);
        if (target?.kind === 'task' && !planMeta.canRunTask(target.units >= 4 ? 4 : 1)) {
          toast.error(
            `Large 4-unit tasks require the Pro plan. Your ${planMeta.planLabel || 'current'} plan runs simple 1-unit tasks.`,
          );
          return;
        }
      }
      setPending((current) => new Set(current).add(installId));
      try {
        const outcome = await runNow(installId);
        if (outcome.error) toast.error(`Phil could not start this task: ${outcome.error}`);
        else toast.success('Phil is running this task now.');
      } catch {
        toast.error('Phil could not start this task. Nothing was run.');
      } finally {
        setPending((current) => {
          const next = new Set(current);
          next.delete(installId);
          return next;
        });
      }
    },
    [planMeta, runNow, state, toast],
  );
  const customWidgetCount =
    state.status === 'ready'
      ? state.widgets.filter((widget) => widget.source.kind === 'your_team').length
      : 0;
  const handleOpenBuilder = useCallback(() => {
    if (onBuild) {
      onBuild();
      return;
    }
    if (!planMeta.canBuildCustom(customWidgetCount)) {
      toast.error(
        customWidgetCount === 0
          ? 'Custom widgets require the Plus or Pro plan. Free includes starter and team widgets.'
          : `Your ${planMeta.planLabel || 'current'} plan has reached its custom widget limit.`,
      );
      return;
    }
    setLibraryOpen(false);
    setBuilderOpen(true);
  }, [customWidgetCount, onBuild, planMeta, toast]);
  const handleSaveBuilt = useCallback(
    async (input: SaveWidgetInput) => {
      const outcome = await saveBuiltWidget(nonprofitId, LAYOUT_TAB[workspace], input);
      if (outcome.ok) {
        setSelectedPageId(input.pageId);
        void queryClient.invalidateQueries({
          queryKey: ['workspace', nonprofitId, 'widgets', LAYOUT_TAB[workspace]],
        });
        toast.success('Widget saved and added.');
        setBuilderOpen(false);
      }
      return outcome;
    },
    [nonprofitId, queryClient, toast, workspace],
  );
  if (!enabled) return null;
  const libraryState: WidgetLibraryState = catalog.isSuccess
    ? { status: 'ready', templates: catalog.data.templates, truncated: catalog.data.truncated }
    : catalog.isError
      ? { status: 'error', retry: () => void catalog.refetch() }
      : { status: 'loading' };
  const installedTemplateIds =
    state.status === 'ready'
      ? new Set(state.widgets.flatMap((widget) => (widget.templateId ? [widget.templateId] : [])))
      : new Set<string>();
  const accent = accentForTab(workspace);
  const label = WORKSPACE_LABEL[workspace];
  const selectedWorkflow = workflowKey ? workflowFor(workspace, workflowKey) : null;
  return (
    <div>
      <WorkspacePageShell
        workspaceLabel={label}
        accent={accent}
        pages={pagesCtrl.pages}
        selectedPageId={selectedPageId}
        nextDecision={pagesCtrl.nextDecision}
        onSelectPage={setSelectedPageId}
        onAddWidget={() => setLibraryOpen(true)}
        actions={pagesCtrl.actions}
      >
        <WidgetLevelActionsContext.Provider
          value={{
            onSetLevel: (id, lvl) => void onSetLevel(id, lvl),
            pendingLevelIds: pendingLevel,
          }}
        >
          <WidgetGrid
            workspaceLabel={label}
            accent={accent}
            nonprofitId={nonprofitId}
            state={state}
            allowance={allowance}
            onRunNow={runNow ? (id) => void onRunNow(id) : undefined}
            pendingRunIds={pending}
            onRemove={(id) => void onRemoveWidget(id)}
            removingIds={removingIds}
          />
        </WidgetLevelActionsContext.Provider>
      </WorkspacePageShell>
      {libraryOpen ? (
        <WidgetLibrary
          workspaceLabel={label}
          state={libraryState}
          installedTemplateIds={installedTemplateIds}
          addingId={addingId}
          onAdd={(id) => void onAddWidget(id)}
          builtIn={WORKFLOW_CATALOG[workspace]}
          onOpenBuiltIn={
            onOpenWorkflow
              ? (key) => {
                  setLibraryOpen(false);
                  onOpenWorkflow(key);
                }
              : undefined
          }
          onBuild={handleOpenBuilder}
          onClose={() => setLibraryOpen(false)}
        />
      ) : null}
      {selectedWorkflow && onCloseWorkflow && workflowContent ? (
        <WorkflowWorkPanel
          title={selectedWorkflow.title}
          workspaceLabel={label}
          accent={accent}
          onClose={onCloseWorkflow}
        >
          {workflowContent}
        </WorkflowWorkPanel>
      ) : null}
      {builderOpen ? (
        <Suspense fallback={null}>
          <LazyWidgetBuilderDrawer
            open={builderOpen}
            tab={LAYOUT_TAB[workspace]}
            pages={pagesCtrl.destinationPages}
            programs={programs}
            initialPageId={selectedPageId}
            onPropose={(input) => proposeWidgetWithPhil(nonprofitId, input)}
            onSave={handleSaveBuilt}
            onClose={() => setBuilderOpen(false)}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
