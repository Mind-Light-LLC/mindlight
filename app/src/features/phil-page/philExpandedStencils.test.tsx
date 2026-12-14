import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  ExpandedStencilSurface,
  assertZeroBubbleOverflow,
  type CardModule,
  type ExpandedStencilContext,
} from '@features/widgets';
import { PhilCardsDataProvider, buildPhilCardModules } from './philActionCards';
import type { PhilPageData } from './usePhilPageData';

const LONG_STRESS =
  'Greater Sacramento Valley Community Food Security and Housing Coalition Grant Renewal Summary';

function makePhilData(over: Partial<PhilPageData> = {}): PhilPageData {
  return {
    ledger: { kind: 'ready', waiting: 1, working: 1 },
    waiting: [
      {
        id: 'w-1',
        title: LONG_STRESS,
        status: 'pending_approval',
        workspaceTabId: 'grants',
        createdAt: '2026-11-15T10:00:00Z',
        updatedAt: '2026-11-15T10:00:00Z',
        proposer: { keyName: 'Grant Scout Agent' },
      } as PhilPageData['waiting'][number],
    ],
    working: [
      {
        id: 'run-1',
        title: LONG_STRESS,
        note: 'Drafting renewal narrative from FY2025 records',
        since: '2026-11-16T11:50:00Z',
        queued: false,
        progress: { done: 2, total: 4 },
      },
    ],
    retryLedger: vi.fn(),
    jobControl: {
      canCancel: true,
      cancellingJobId: null,
      error: null,
      cancel: vi.fn().mockResolvedValue(undefined),
    },
    guardrails: {
      loading: false,
      error: false,
      canEdit: true,
      saving: false,
      saveError: null,
      state: {
        paused: false,
        pauseReason: null,
        pausedAt: null,
        autoEnabled: true,
        autoMaxAmountCents: 100_000,
        allowExternalSendAuto: false,
        updatedAt: '2026-11-15T12:00:00Z',
      } as NonNullable<PhilPageData['guardrails']['state']>,
      retry: vi.fn(),
      save: vi.fn().mockResolvedValue(true),
    },
    log: {
      readable: true,
      rows: [
        {
          id: 'turn-1',
          createdAt: '2026-11-16T10:00:00Z',
          who: 'Rosa Tran',
          door: 'SMS',
          asked: LONG_STRESS,
          question: `What is our FY25 revenue for ${LONG_STRESS}?`,
          reply: 'Your FY2025 annual revenue on record is $12,450,000 from Form 990.',
          result: { kind: 'answered', label: 'Answered', tone: 'done', reason: null },
          sessionKey: 'u-1|sms',
          latencyMs: null,
          citationCount: 2,
        },
      ],
      loading: false,
      error: false,
      hasMore: false,
      loadingMore: false,
      loadMore: vi.fn(),
      retry: vi.fn(),
    },
    conversations: {
      rows: [
        {
          id: 'conv-1',
          title: LONG_STRESS,
          preview: 'Revenue is $12.45M across 48,200 people served.',
          updatedAt: '2026-11-16T11:30:00Z',
          channel: 'Workspace',
          userMessage: `Summarize ${LONG_STRESS} for our board packet.`,
          philMessage: 'Revenue is $12.45M across 48,200 people served, per your FY25 990.',
          citations: ['Form 990 (FY25)', 'Programs ledger'],
        },
      ],
      loading: false,
      error: false,
      retry: vi.fn(),
    },
    doors: [
      {
        id: 'web',
        name: 'Workspace',
        detail: 'Always on for signed-in team members',
        status: 'Active',
        tone: 'on',
      },
      {
        id: 'sms',
        name: 'Text & SMS',
        detail: 'Text Phil from verified numbers',
        status: 'Active',
        tone: 'on',
      },
      {
        id: 'agents',
        name: 'Outside agents',
        detail: '2 active MCP keys',
        status: 'Active',
        tone: 'on',
      },
    ],
    channelUsage: { kind: 'unavailable' },
    reach: [],
    openTab: vi.fn(),
    nonprofitId: 'np-1',
    userId: 'u-1',
    isAdminViewer: true,
    team: [],
    textOnPlan: true,
    ...over,
  };
}

function renderPhilExpanded(
  mod: CardModule,
  data: PhilPageData,
  overrides: Partial<ExpandedStencilContext> = {},
) {
  const ctx: ExpandedStencilContext = {
    card: mod.card,
    page: mod.card.page,
    visibility: 'full',
    orgKey: 'np-1',
    collapse: vi.fn(),
    open: vi.fn(),
    onDataMutated: vi.fn(),
    ...overrides,
  };
  if (!mod.expanded) throw new Error(`Card ${mod.card.key} missing expanded stencil`);
  return render(
    <PhilCardsDataProvider data={data} now={new Date('2026-11-16T12:00:00Z')}>
      <ExpandedStencilSurface
        stencil={mod.expanded}
        context={ctx}
        title={mod.card.title}
        icon={mod.icon}
        page={mod.card.page}
        motion="settled"
      />
    </PhilCardsDataProvider>,
  );
}

describe('Phil expanded stencils (4 cards)', () => {
  const modules = buildPhilCardModules(true);

  it('migrated all 4 Phil CardModules to stencil + expanded with no Popup or Face', () => {
    expect(modules).toHaveLength(4);
    for (const mod of modules) {
      expect(mod.stencil).toBeDefined();
      expect(mod.expanded).toBeDefined();
      expect('Popup' in mod && mod.Popup).toBeFalsy();
      expect('Face' in mod && mod.Face).toBeFalsy();
    }
  });

  it.each(modules.map((m) => [m.card.key, m] as const))(
    'renders %s through ExpandedStencilSurface with zero bubble overflow on stress strings',
    (_key, mod) => {
      const { container } = renderPhilExpanded(mod, makePhilData());
      expect(screen.getByTestId('expanded-stencil-card')).toBeInTheDocument();
      assertZeroBubbleOverflow(container);
    },
  );

  it('renders cited Web and SMS dossier in chats and hides transcripts in summary mode', () => {
    const chatsMod = modules.find((m) => m.card.key === 'chats')!;
    const data = makePhilData();
    const { unmount } = renderPhilExpanded(chatsMod, data);

    // Select the Web conversation to inspect cited chat bubbles
    fireEvent.click(screen.getAllByRole('button', { name: /Workspace/i })[0]);
    expect(screen.getByText('Form 990 (FY25)')).toBeInTheDocument();
    expect(screen.getByText('Programs ledger')).toBeInTheDocument();
    unmount();

    // Summary visibility hides transcript content
    renderPhilExpanded(chatsMod, data, { visibility: 'summary' });
    expect(screen.queryByText('Form 990 (FY25)')).toBeNull();
  });

  it('requires confirmation before saving guardrails and respects readOnlyActor', async () => {
    const guardrailsMod = modules.find((m) => m.card.key === 'guardrails')!;
    const data = makePhilData();
    const { unmount } = renderPhilExpanded(guardrailsMod, data);

    fireEvent.click(screen.getByRole('button', { name: 'Save guardrails' }));
    expect(data.guardrails.save).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm guardrails' }));
    await waitFor(() => {
      expect(data.guardrails.save).toHaveBeenCalledTimes(1);
    });
    unmount();

    // Read-only viewer sees no write buttons
    renderPhilExpanded(guardrailsMod, data, { readOnlyActor: 'Workspace admin' });
    expect(screen.queryByRole('button', { name: 'Save guardrails' })).toBeNull();
    expect(screen.getByTestId('expanded-readonly-note')).toBeInTheDocument();
  });
});
