import { createElement } from 'react';
import { CardFace } from './stencils/StencilFace';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  invoke: vi.fn(),
  listOrgFeatureFlags: vi.fn(),
  getNonprofitById: vi.fn(),
  listInstalledForPage: vi.fn(),
  saveCustomCard: vi.fn(),
  updateViewerScope: vi.fn(),
  publishSharedTemplate: vi.fn(),
  loadCustomViewSnapshot: vi.fn(),
  taskCreate: vi.fn(),
  layoutListForPage: vi.fn(),
  layoutInstallOnPage: vi.fn(),
  layoutSetLevel: vi.fn(),
  layoutRemove: vi.fn(),
  latestForInstalls: vi.fn(),
  runNow: vi.fn(),
}));

vi.mock('@api/client', () => ({ api: { supabase: { functions: { invoke: h.invoke } } } }));
vi.mock('@api/domains/nonprofits', () => ({ getNonprofitById: h.getNonprofitById }));
vi.mock('@api/domains/widgets/viewCardsApi', () => ({
  viewCardsApi: {
    listInstalledForPage: h.listInstalledForPage,
    saveCustomCard: h.saveCustomCard,
    updateViewerScope: h.updateViewerScope,
    publishSharedTemplate: h.publishSharedTemplate,
  },
}));
vi.mock('@api/domains/orgFeatureFlags', () => ({ listOrgFeatureFlags: h.listOrgFeatureFlags }));
vi.mock('./customViewSnapshots', () => ({ loadCustomViewSnapshot: h.loadCustomViewSnapshot }));
vi.mock('@api/domains/taskBank', () => ({ widgetCreationApi: { create: h.taskCreate } }));
vi.mock('@api/domains/widgets/widgetLayoutApi', () => ({
  widgetLayoutApi: {
    listForPage: h.layoutListForPage,
    installOnPage: h.layoutInstallOnPage,
    setLevel: h.layoutSetLevel,
    remove: h.layoutRemove,
  },
}));
vi.mock('@api/domains/widgets/taskRunsApi', () => ({
  taskRunsApi: { latestForInstalls: h.latestForInstalls },
}));
vi.mock('@api/domains/widgets/taskRunNow', () => ({ taskRunNowApi: { runNow: h.runNow } }));

import type { CardSlot } from './CardFrame';
import type { CardViewer } from './cardVisibility';
import {
  createCustomViewPageController,
  type CustomViewControllerHooks,
  type CustomViewGridEntry,
  type CustomViewPageController,
  type CustomViewPageState,
} from './customViewRuntime';

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const TPL_ID = '22222222-2222-4222-8222-222222222222';
const TASK_ID = '55555555-5555-4555-8555-555555555555';
const slot = (card: CardSlot['card']): CardSlot => ({
  card,
  visibility: 'full',
  savedSize: card.defaultSize,
  size: card.defaultSize,
  sizeClass: 'wide',
  lifted: false,
  controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
});

function deferred<T>() {
  let resolve!: (val: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe('createCustomViewPageController', () => {
  let latest: CustomViewPageState | null = null;
  let onDraftSaved = vi.fn();
  let onCardRemoved = vi.fn();
  let onAnnounce = vi.fn();

  const makeController = (
    viewer: CardViewer,
    page: 'donors' | 'finances' = 'donors',
  ): CustomViewPageController => {
    const hooks: CustomViewControllerHooks = {
      onStateChange: (s) => {
        latest = s;
      },
      onDraftSaved,
      onCardRemoved,
      onAnnounce,
    };
    return createCustomViewPageController({
      nonprofitId: ORG_ID,
      pageId: null,
      page,
      viewer,
      hooks,
    });
  };

  beforeEach(() => {
    latest = null;
    onDraftSaved = vi.fn();
    onCardRemoved = vi.fn();
    onAnnounce = vi.fn();
    h.invoke.mockReset();
    h.listOrgFeatureFlags.mockReset().mockResolvedValue({
      data: [],
      error: null,
    });
    h.getNonprofitById
      .mockReset()
      .mockResolvedValue({ id: ORG_ID, verification_status: 'fully_verified' });
    h.listInstalledForPage.mockReset().mockResolvedValue({ data: [], error: null });
    h.saveCustomCard.mockReset().mockResolvedValue({ data: null, error: null });
    h.loadCustomViewSnapshot.mockReset().mockResolvedValue({ donations: [] });
    h.taskCreate.mockReset();
    h.layoutListForPage.mockReset().mockResolvedValue({ data: [], error: null });
    h.layoutInstallOnPage.mockReset();
    h.layoutSetLevel.mockReset();
    h.layoutRemove.mockReset().mockResolvedValue({ error: null });
    h.latestForInstalls.mockReset().mockResolvedValue({ data: {}, error: null });
    h.runNow.mockReset();
  });

  afterEach(() => vi.clearAllMocks());

  it('hydrates feature flag state and installed custom cards for the active page', async () => {
    h.listInstalledForPage.mockResolvedValue({
      data: [
        {
          installId: '33333333-3333-4333-8333-333333333333',
          cardKey: 'view.33333333-3333-4333-8333-333333333333',
          templateId: '22222222-2222-4222-8222-222222222222',
          authorNonprofitId: ORG_ID,
          addedBy: null,
          tab: 'donors',
          pageId: null,
          viewerScope: 'all_allowed',
          shared: false,
          descriptor: {
            version: 1,
            kind: 'view',
            title: 'Monthly donor giving',
            tab: 'donors',
            units: 2,
            spec: { dataset: 'donations', mark: 'bars', viewDataset: 'donations_ledger' },
          },
          createdAt: '2026-11-15T00:00:00Z',
        },
      ],
      error: null,
    });

    const controller = makeController({ tier: 0, role: 'owner' }, 'donors');
    await controller.hydrate();
    expect(latest?.buildEnabled).toBe(true);
    const entries: readonly CustomViewGridEntry[] = latest?.entries ?? [];
    expect(entries.map((e) => e.key)).toEqual(['view.33333333-3333-4333-8333-333333333333']);
    expect(h.loadCustomViewSnapshot).toHaveBeenCalledWith(ORG_ID, 'donations_ledger');
  });

  it('blocks unauthorized role prompts before calling widget-compose', async () => {
    const controller = makeController({ tier: 5, role: 'volunteer' }, 'finances');
    await controller.hydrate();
    await controller.startDraft('Show payroll salaries by department');
    expect(h.invoke).not.toHaveBeenCalled();
    expect(latest?.entries).toHaveLength(0);
    expect(latest?.notice).toContain("Can't create card");
  });

  it('places an in-place developing draft on the grid, transitions to ready, and clears provenance for Gemini', async () => {
    const pending = deferred<{ data: unknown; error: null }>();
    h.invoke.mockReturnValue(pending.promise);

    const controller = makeController({ tier: 0, role: 'owner' }, 'donors');
    await controller.hydrate();
    const run = controller.startDraft('Pie chart of top donors');

    expect(latest?.entries).toHaveLength(1);
    expect(latest?.entries[0]?.key).toBe('draft.phil-1');
    expect(latest?.entries[0]?.isDraft).toBe(true);

    pending.resolve({
      data: {
        ok: true,
        reviewRequired: true,
        descriptor: {
          version: 1,
          kind: 'view',
          title: 'Top donors split',
          dataset: 'donations_ledger',
          mark: 'rings',
          detailLevel: 'summary',
          span: 'standard',
          summary: 'Aggregate giving distribution.',
        },
        provenance: {
          provider: 'google',
          modelId: 'gemini-2.5-flash',
          promptSha256: 'a'.repeat(64),
          proposedAt: '2026-11-15T00:00:00Z',
        },
      },
      error: null,
    });
    await run;
    expect(latest?.entries[0]?.module.card.title).toBe('Top donors split');
    expect(latest?.notice).toBeNull();
  });

  it('retains failed drafts in an error stage and recovers cleanly on Retry', async () => {
    h.invoke.mockResolvedValueOnce({ data: { ok: false, error: 'unavailable' }, error: null });
    const c = makeController({ tier: 0, role: 'owner' }, 'donors');
    await c.hydrate();
    await c.startDraft('Donor retention trend');
    const face = (e = latest!.entries[0]!) =>
      render(createElement(CardFace, { module: e.module, slot: slot(e.module.card) }));
    const { rerender } = face();
    expect(screen.getByTestId('v8-developing-card').getAttribute('data-stage')).toBe('error');

    h.invoke.mockResolvedValueOnce({
      data: {
        ok: true,
        kind: 'view',
        explanation: 'Tracks gifts.',
        descriptor: {
          version: 1,
          kind: 'view',
          title: 'Monthly donor bars',
          dataset: 'donations_ledger',
          mark: 'bars',
          detailLevel: 'summary',
          span: 'standard',
          summary: 'Totals.',
        },
      },
      error: null,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(latest?.entries[0]?.module.card.title).toBe('Monthly donor bars'));
    rerender(
      createElement(CardFace, {
        module: latest!.entries[0]!.module,
        slot: slot(latest!.entries[0]!.module.card),
      }),
    );
    expect(screen.getByText("Review Phil's draft before saving")).toBeInTheDocument();
  });

  it('builds a task draft, verifies Test output, saves, runs, sets level, and removes', async () => {
    const taskDesc = {
      version: 1,
      kind: 'task',
      title: 'Daily thank-you queue',
      tab: 'donors',
      trigger: { schedule: '0 8 * * *' },
      defaultLevel: 'suggest',
      units: 1,
      summary: 'Drafts thank-you notes.',
      reads: ['donations.recent'],
      actions: ['draft_thank_you_notes'],
      forbids: ['send_email'],
    };
    const taskInstall = {
      id: TASK_ID,
      nonprofitId: ORG_ID,
      templateId: TPL_ID,
      name: 'Daily thank-you queue',
      kind: 'task',
      tab: 'donors',
      pageId: null,
      level: 'suggest',
      schedule: '0 8 * * *',
      lastRunAt: null,
      nextRunAt: null,
      descriptor: taskDesc,
      authorNonprofitId: ORG_ID,
    };
    const prov = {
      provider: 'openai',
      modelId: 'gpt-4o-mini',
      promptSha256: 'c'.repeat(64),
      proposedAt: '2026-11-16T00:00:00Z',
    };
    h.invoke.mockResolvedValueOnce({
      data: {
        ok: true,
        kind: 'task',
        explanation: 'Checks gifts.',
        descriptor: taskDesc,
        provenance: prov,
      },
      error: null,
    });
    h.taskCreate.mockResolvedValueOnce({ data: { templateId: TPL_ID, kind: 'task' }, error: null });
    h.layoutInstallOnPage.mockResolvedValueOnce({ data: taskInstall, error: null });

    const c = makeController({ tier: 0, role: 'owner' }, 'donors');
    await c.hydrate();
    await c.startDraft('Create a thank-you queue task button');
    const { rerender } = render(
      createElement(CardFace, {
        module: latest!.entries[0]!.module,
        slot: slot(latest!.entries[0]!.module.card),
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Test output' }));
    await waitFor(() =>
      expect(screen.getByTestId('v8-task-test-output').textContent).toContain(
        'Output check passed',
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save card' }));
    await waitFor(() =>
      expect(onDraftSaved).toHaveBeenCalledWith(
        'draft.phil-1',
        `task.${TASK_ID}`,
        expect.objectContaining({ isDraft: false }),
      ),
    );
    rerender(
      createElement(CardFace, {
        module: latest!.entries[0]!.module,
        slot: slot(latest!.entries[0]!.module.card),
      }),
    );
    h.runNow.mockResolvedValueOnce({ queued: true, error: null });
    fireEvent.click(screen.getByRole('button', { name: 'Run now' }));
    await waitFor(() => expect(h.runNow).toHaveBeenCalledWith(TASK_ID));
    h.layoutSetLevel.mockResolvedValueOnce({
      data: { ...taskInstall, level: 'approve' },
      error: null,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(h.layoutSetLevel).toHaveBeenCalledWith(TASK_ID, 'approve'));
    fireEvent.click(screen.getByRole('button', { name: 'Remove card' }));
    await waitFor(() => expect(onCardRemoved).toHaveBeenCalledWith(`task.${TASK_ID}`));
  });
});
