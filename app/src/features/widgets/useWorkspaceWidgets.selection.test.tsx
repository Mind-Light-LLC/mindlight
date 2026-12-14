import type { ComponentProps, ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SaveWidgetInput, WidgetBuilderDrawerProps } from '@features/widget-builder';

const listForTab = vi.hoisted(() => vi.fn());
const listForPage = vi.hoisted(() => vi.fn());
const listPages = vi.hoisted(() => vi.fn());
const createPage = vi.hoisted(() => vi.fn());
const listForWorkspace = vi.hoisted(() => vi.fn());
const saveBuiltWidget = vi.hoisted(() => vi.fn());

vi.mock('@api', () => ({
  taskRunNowApi: { runNow: vi.fn() },
  taskRunsApi: { monthlyCountedUnits: vi.fn().mockResolvedValue({ data: 0, error: null }) },
  widgetLayoutApi: { listForTab, listForPage },
  widgetLibraryApi: { listForWorkspace },
  workspacePageApi: { list: listPages, create: createPage },
}));
vi.mock('./widgetComposeClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./widgetComposeClient')>()),
  saveBuiltWidget,
}));
vi.mock('@features/widget-builder', () => ({
  WidgetBuilderDrawer: ({ onSave }: Pick<WidgetBuilderDrawerProps, 'onSave'>) => (
    <button
      type="button"
      onClick={() => void onSave({ pageId: 'page-board', programId: null } as SaveWidgetInput)}
    >
      Confirm widget
    </button>
  ),
}));
vi.mock('./WidgetLibrary', () => ({
  WidgetLibrary: ({
    onBuild,
    onOpenBuiltIn,
  }: {
    onBuild: () => void;
    onOpenBuiltIn?: (key: string) => void;
  }) => (
    <div>
      <button type="button" onClick={onBuild}>
        Build widget
      </button>
      <button type="button" onClick={() => onOpenBuiltIn?.('funds')}>
        Open Funds
      </button>
    </div>
  ),
}));
vi.mock('./WorkflowWorkPanel', () => ({
  WorkflowWorkPanel: ({ children, onClose }: { children: ReactNode; onClose: () => void }) => (
    <div data-testid="workflow-panel">
      {children}
      <button type="button" onClick={onClose}>
        Close workflow
      </button>
    </div>
  ),
}));
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn() }),
}));
vi.mock('@features/phil', () => ({ accentForTab: () => '#22c55e' }));
vi.mock('@features/workspace-pages', () => ({
  WorkspacePageShell: ({
    actions,
    selectedPageId,
    onAddWidget,
    children,
  }: {
    actions: { create: (title: string) => Promise<{ ok: boolean }> };
    selectedPageId: string | null;
    onAddWidget: () => void;
    children: ReactNode;
  }) => (
    <div>
      <button type="button" onClick={() => void actions.create('Board work')}>
        Create page
      </button>
      <button type="button" onClick={onAddWidget}>
        Add widget
      </button>
      <output data-testid="selected-page">{selectedPageId ?? 'overview'}</output>
      {children}
    </div>
  ),
}));
vi.mock('./WidgetGrid', () => ({ WidgetGrid: () => null }));

import { WorkspaceWidgets } from './WorkspaceWidgets';

const mount = (props?: Partial<ComponentProps<typeof WorkspaceWidgets>>) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <WorkspaceWidgets workspace="financials" nonprofitId="org-1" {...props} />
    </QueryClientProvider>,
  );

describe('workspace page selection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listForTab.mockResolvedValue({ data: [], error: null });
    listForPage.mockResolvedValue({ data: [], error: null });
    listPages.mockResolvedValue({ data: [], error: null });
    createPage.mockResolvedValue({ data: { id: 'page-new', title: 'Board work' }, error: null });
    listForWorkspace.mockResolvedValue({ data: { templates: [], truncated: false }, error: null });
    saveBuiltWidget.mockResolvedValue({ ok: true });
  });

  it('loads the new page grid when a page is created', async () => {
    mount();
    await waitFor(() => expect(listForTab).toHaveBeenCalledWith('org-1', 'financials'));
    fireEvent.click(screen.getByRole('button', { name: 'Create page' }));
    await waitFor(() =>
      expect(createPage).toHaveBeenCalledWith('org-1', 'financials', 'Board work'),
    );
    await waitFor(() => expect(screen.getByTestId('selected-page')).toHaveTextContent('page-new'));
    await waitFor(() =>
      expect(listForPage).toHaveBeenCalledWith('org-1', 'financials', 'page-new'),
    );
  });

  it('opens the destination page after Phil builds a widget for it', async () => {
    listPages.mockResolvedValue({
      data: [{ id: 'page-board', title: 'Board work', pinned: false }],
      error: null,
    });
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Add widget' }));
    fireEvent.click(screen.getByRole('button', { name: 'Build widget' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm widget' }));
    await waitFor(() => expect(saveBuiltWidget).toHaveBeenCalledOnce());
    await waitFor(() =>
      expect(screen.getByTestId('selected-page')).toHaveTextContent('page-board'),
    );
    await waitFor(() =>
      expect(listForPage).toHaveBeenCalledWith('org-1', 'financials', 'page-board'),
    );
  });

  it('opens a built-in workflow from the library without installing a template', async () => {
    const onOpenWorkflow = vi.fn();
    mount({ onOpenWorkflow });
    fireEvent.click(screen.getByRole('button', { name: 'Add widget' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Funds' }));
    expect(onOpenWorkflow).toHaveBeenCalledWith('funds');
    expect(screen.queryByRole('button', { name: 'Build widget' })).toBeNull();
    await waitFor(() => expect(listForWorkspace).toHaveBeenCalledOnce());
  });

  it('hosts the selected workflow in a dismissible work panel', () => {
    const onCloseWorkflow = vi.fn();
    mount({
      workflowKey: 'funds',
      workflowContent: <button type="button">Allocate fund</button>,
      onCloseWorkflow,
    });
    expect(screen.getByTestId('workflow-panel')).toHaveTextContent('Allocate fund');
    fireEvent.click(screen.getByRole('button', { name: 'Close workflow' }));
    expect(onCloseWorkflow).toHaveBeenCalledOnce();
  });
});
