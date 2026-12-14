import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TaskDescriptorV1 } from '@lib/widgetDescriptorV1';

const h = vi.hoisted(() => ({
  create: vi.fn(),
  listForPage: vi.fn(),
  installOnPage: vi.fn(),
  setLevel: vi.fn(),
  remove: vi.fn(),
  latestForInstalls: vi.fn(),
  runNow: vi.fn(),
}));
vi.mock('@api/domains/taskBank', () => ({ widgetCreationApi: { create: h.create } }));
vi.mock('@api/domains/widgets/widgetLayoutApi', () => ({
  widgetLayoutApi: {
    listForPage: h.listForPage,
    installOnPage: h.installOnPage,
    setLevel: h.setLevel,
    remove: h.remove,
  },
}));
vi.mock('@api/domains/widgets/taskRunsApi', () => ({
  taskRunsApi: { latestForInstalls: h.latestForInstalls },
}));
vi.mock('@api/domains/widgets/taskRunNow', () => ({ taskRunNowApi: { runNow: h.runNow } }));

import {
  createTaskActionsController,
  humanizeTaskTrigger,
  hydrateCustomTaskCards,
  normalizeTaskDescriptorTab,
  saveCustomTaskDraft,
  type InstalledTaskCard,
} from './customTaskCompose';
import {
  compileCustomView,
  isTaskDescriptorV1,
  isValidTaskTrigger,
  verifyCustomTaskDraft,
} from './viewEvaluator';

const ORG = '11111111-1111-4111-8111-111111111111';
const TPL = '22222222-2222-4222-8222-222222222222';
const INST = '33333333-3333-4333-8333-333333333333';
const TASK: TaskDescriptorV1 = {
  version: 1,
  kind: 'task',
  title: 'Weekly grant digest',
  tab: 'grants',
  trigger: { schedule: '0 9 * * 1' },
  defaultLevel: 'suggest',
  units: 1,
  summary: 'Lists grants.',
  reads: ['grants.deadlines'],
  actions: ['draft_grant_summary'],
  forbids: ['send_email'],
};
const PROV = {
  provider: 'openai' as const,
  modelId: 'gpt-4o-mini',
  promptSha256: 'a'.repeat(64),
  proposedAt: '2026-11-16T00:00:00Z',
};

describe('customTaskCompose & verification', () => {
  beforeEach(() => vi.clearAllMocks());

  it('validates task descriptors, triggers, copy, home tab, and staged output', () => {
    expect(isValidTaskTrigger({ schedule: '0 9 * * 1' })).toBe(true);
    expect(isValidTaskTrigger({ event: 'grant.deadline_approaching' })).toBe(true);
    expect(isValidTaskTrigger({ bad: true })).toBe(false);
    expect(isTaskDescriptorV1(TASK)).toBe(true);
    expect(isTaskDescriptorV1({ ...TASK, actions: [] })).toBe(false);
    expect(humanizeTaskTrigger('0 9 * * 1', null)).toBe('Runs every Monday');
    expect(humanizeTaskTrigger(null, { event: 'gift.received' })).toBe('When a gift arrives');
    expect(
      normalizeTaskDescriptorTab({ ...TASK, tab: 'home', actions: ['thank_donor'] }, 'home').tab,
    ).toBe('donors');
    expect(verifyCustomTaskDraft(TASK, { grants: [] }).message).toContain('0 records yet');
    const row = {
      id: 'g1',
      funder: 'Harbor',
      title: 'Arts',
      stage: 'submitted' as const,
      amountCents: 250000,
      deadlineIso: '2026-12-01',
    };
    expect(verifyCustomTaskDraft(TASK, { grants: [row] }).message).toContain('1 record ready');
    expect(
      compileCustomView(
        {
          title: 'Grants',
          dataset: 'grants_portfolio',
          mark: 'bars',
          detailLevel: 'summary',
          span: 'wide',
          summary: 'By stage.',
        },
        'full',
        { grants: [] },
      ).ok,
    ).toBe(true);
  });

  it('hydrates, saves drafts, runs actions, sets level, and removes', async () => {
    const install = {
      id: INST,
      nonprofitId: ORG,
      templateId: TPL,
      name: TASK.title,
      kind: 'task' as const,
      tab: 'grants' as const,
      pageId: null,
      level: 'suggest' as const,
      schedule: '0 9 * * 1',
      lastRunAt: null,
      nextRunAt: null,
      descriptor: TASK,
      authorNonprofitId: ORG,
    };
    const run = {
      id: 'r1',
      installId: INST,
      status: 'delivered' as const,
      resultSummary: '2 deadlines.',
      resultCitations: [{ kind: 'grant' }],
      unitsSpent: 1,
      createdAt: '2026-11-16T08:00:00Z',
      finishedAt: '2026-11-16T08:00:10Z',
      errorMessage: null,
    };
    h.listForPage.mockResolvedValueOnce({ data: [install], error: null });
    h.latestForInstalls.mockResolvedValueOnce({ data: { [INST]: run }, error: null });
    let cards: InstalledTaskCard[] = await hydrateCustomTaskCards(ORG, 'grants', null);
    expect(cards[0]?.cardKey).toBe(`task.${INST}`);
    expect(cards[0]?.latestRun?.resultSummary).toBe('2 deadlines.');

    h.create.mockResolvedValueOnce({ data: { templateId: TPL, kind: 'task' }, error: null });
    h.installOnPage.mockResolvedValueOnce({ data: { ...install, pageId: 'p1' }, error: null });
    const saved = await saveCustomTaskDraft({
      nonprofitId: ORG,
      tab: 'home',
      pageId: 'p1',
      descriptor: { ...TASK, tab: 'home' },
      provenance: PROV,
    });
    expect(saved.cardKey).toBe(`task.${INST}`);

    const removed = vi.fn();
    const ctrl = createTaskActionsController({
      isDisposed: () => false,
      updateTasks: (fn) => {
        cards = fn(cards);
      },
      onCardRemoved: removed,
      announce: vi.fn(),
      emit: vi.fn(),
    });
    h.runNow.mockResolvedValueOnce({ queued: true, error: null });
    await ctrl.runNow(INST);
    h.setLevel.mockResolvedValueOnce({ data: { id: INST, level: 'approve' }, error: null });
    await ctrl.setLevel(INST, 'approve');
    expect(cards[0]?.level).toBe('approve');
    h.remove.mockResolvedValueOnce({ error: null });
    await ctrl.remove(INST);
    expect(removed).toHaveBeenCalledWith(`task.${INST}`);
    ctrl.dispose();
  });
});
