/**
 * Expanded stencil tests for all 7 Team cards (`board`, `routing`, `staff`, `leadership`,
 * `volunteers`, `opportunities`, `field-reports`): proves each card renders through
 * `ExpandedStencilSurface`, passes `assertZeroBubbleOverflow` on normal and long-text stress
 * inputs, honors summary visibility, and wires governed writes through `onAction`.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ExpandedStencilSurface,
  assertZeroBubbleOverflow,
  type CardModule,
  type ExpandedStencilContext,
} from '@features/widgets';
import { TeamPageDataValue } from '../data/TeamPageDataProvider';
import type { TeamPageData } from '../data/teamPageData';
import { teamPageFixture } from '../data/teamPageFixture';
import {
  BOARD_CARD,
  LEADERSHIP_CARD,
  ROUTING_CARD,
  STAFF_CARD,
  TeamPageDoorsProvider,
} from './coreCards';
import { FIELD_REPORTS_CARD, OPPORTUNITIES_CARD, VOLUNTEERS_CARD } from './volunteerAndFieldCards';

const executeWorkItemMock = vi.fn().mockResolvedValue({ success: true });
const rejectWorkItemMock = vi.fn().mockResolvedValue({ success: true });
const moveTaskMock = vi.fn().mockResolvedValue({ error: null });
const saveRoutingMock = vi.fn().mockResolvedValue({ error: null });
const cancelInviteMock = vi.fn().mockResolvedValue({ error: null });
const listVolunteersMock = vi.fn().mockResolvedValue({
  data: [
    {
      id: 'vol-community-1',
      name: 'Community Pantry Volunteer Coordinator For Greater Bay Area Programs',
      status: 'active',
      role: 'Distribution Lead',
      total_hours: 42,
    },
  ],
  error: null,
});
const listOpportunitiesMock = vi.fn().mockResolvedValue({
  data: [
    {
      id: 'opp-1',
      title: 'Saturday Morning Community Food Distribution And Family Intake Shift',
      status: 'open',
      location: 'Oakland Main Pantry Warehouse And Mobile Distribution Van',
      volunteers_needed: 12,
      volunteers_signed_up: 7,
    },
  ],
  error: null,
});
const acceptProposalMock = vi
  .fn()
  .mockResolvedValue({ data: { resultKind: 'metric' }, error: null });
const rejectProposalMock = vi.fn().mockResolvedValue({ error: null });

vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    assistantActions: {
      ...actual.assistantActions,
      executeWorkItem: (...args: unknown[]) => executeWorkItemMock(...args),
      rejectWorkItem: (...args: unknown[]) => rejectWorkItemMock(...args),
    },
    boardItemsApi: {
      ...actual.boardItemsApi,
      moveTask: (...args: unknown[]) => moveTaskMock(...args),
    },
    capabilityRoutesApi: {
      ...actual.capabilityRoutesApi,
      save: (...args: unknown[]) => saveRoutingMock(...args),
    },
    teamApi: {
      ...actual.teamApi,
      listVolunteers: (...args: unknown[]) => listVolunteersMock(...args),
      cancelInvite: (...args: unknown[]) => cancelInviteMock(...args),
    },
    volunteerOpportunitiesApi: {
      ...actual.volunteerOpportunitiesApi,
      list: (...args: unknown[]) => listOpportunitiesMock(...args),
    },
    fieldProposalReviewApi: {
      ...actual.fieldProposalReviewApi,
      accept: (...args: unknown[]) => acceptProposalMock(...args),
      reject: (...args: unknown[]) => rejectProposalMock(...args),
    },
  };
});

const STRESS_TITLE =
  'Neighborhood Coalition For Equitable Youth Housing, Food Security And Community Resilience';

function stressFixture(): TeamPageData {
  const base = teamPageFixture();
  return {
    ...base,
    team: base.team.map((m, idx) =>
      idx === 0
        ? {
            ...m,
            job_title: STRESS_TITLE,
            profiles: { full_name: `${STRESS_TITLE} Director` },
          }
        : m,
    ),
    board: base.board
      ? {
          tasks: base.board.tasks.map((t) => ({ ...t, title: STRESS_TITLE })),
          workItems: base.board.workItems.map((w) => ({ ...w, title: STRESS_TITLE })),
        }
      : null,
    fieldReports: (base.fieldReports ?? []).map((p) => ({
      ...p,
      proposed: { ...p.proposed, summary: STRESS_TITLE },
      evidence: { ...p.evidence, workerName: STRESS_TITLE },
    })),
  };
}

function renderExpanded(
  module: CardModule,
  opts: {
    data?: TeamPageData;
    visibility?: 'full' | 'summary';
    readOnlyActor?: string | null;
  } = {},
) {
  const data = opts.data ?? teamPageFixture();
  const stencil = module.expanded;
  if (!stencil) throw new Error(`${module.card.key} is missing expanded stencil`);
  const context: ExpandedStencilContext = {
    card: module.card,
    page: 'team',
    visibility: opts.visibility ?? 'full',
    orgKey: data.nonprofitId,
    readOnlyActor: opts.readOnlyActor ?? null,
    collapse: vi.fn(),
    open: vi.fn(),
    onDataMutated: vi.fn(),
  };
  return render(
    <TeamPageDataValue value={data}>
      <TeamPageDoorsProvider
        value={{
          nonprofit: { id: data.nonprofitId, name: 'Sunrise Community Alliance' },
          isOwner: true,
          volunteers: [],
          onRefresh: vi.fn(),
          initialVolunteersBody: 'overview',
          onNavigateTab: vi.fn(),
        }}
      >
        <ExpandedStencilSurface
          stencil={stencil}
          context={context}
          title={module.card.title}
          icon={module.icon}
          page="team"
          motion="settled"
        />
      </TeamPageDoorsProvider>
    </TeamPageDataValue>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const ALL_TEAM_CARDS: readonly {
  name: string;
  module: CardModule;
  expectedKind: string;
}[] = [
  { name: 'board', module: BOARD_CARD, expectedKind: 'dossier-split' },
  { name: 'routing', module: ROUTING_CARD, expectedKind: 'kanban-board' },
  { name: 'staff', module: STAFF_CARD, expectedKind: 'creator-studio' },
  { name: 'leadership', module: LEADERSHIP_CARD, expectedKind: 'dossier-split' },
  { name: 'volunteers', module: VOLUNTEERS_CARD, expectedKind: 'dossier-split' },
  { name: 'opportunities', module: OPPORTUNITIES_CARD, expectedKind: 'creator-studio' },
  { name: 'field-reports', module: FIELD_REPORTS_CARD, expectedKind: 'action-queue' },
];

describe('Team expanded stencils', () => {
  for (const entry of ALL_TEAM_CARDS) {
    it(`${entry.name} renders ${entry.expectedKind} with zero bubble overflow (normal + stress)`, async () => {
      expect(entry.module.expanded?.kind).toBe(entry.expectedKind);
      expect(entry.module.Popup).toBeUndefined();

      const normal = renderExpanded(entry.module);
      await waitFor(() => {
        expect(screen.getByTestId('expanded-stencil-card')).toBeTruthy();
      });
      expect(() => assertZeroBubbleOverflow(normal.container)).not.toThrow();
      normal.unmount();

      const stress = renderExpanded(entry.module, { data: stressFixture() });
      await waitFor(() => {
        expect(screen.getByTestId('expanded-stencil-card')).toBeTruthy();
      });
      expect(() => assertZeroBubbleOverflow(stress.container)).not.toThrow();
    });
  }

  it('hides names and write buttons at summary visibility on board and field-reports', () => {
    renderExpanded(BOARD_CARD, { visibility: 'summary' });
    expect(screen.getByText('Totals only')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    cleanup();

    renderExpanded(FIELD_REPORTS_CARD, { visibility: 'summary' });
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
  });

  it('confirms before accepting a field report via fieldProposalReviewApi.accept', async () => {
    renderExpanded(FIELD_REPORTS_CARD);
    const acceptButtons = screen.getAllByRole('button', { name: 'Accept' });
    fireEvent.click(acceptButtons[0]);
    const confirmBtn = screen.getByRole('button', { name: 'Accept report' });
    fireEvent.click(confirmBtn);
    await waitFor(() => {
      expect(acceptProposalMock).toHaveBeenCalledTimes(1);
    });
  });

  it('hides write actions when readOnlyActor is set', () => {
    renderExpanded(FIELD_REPORTS_CARD, { readOnlyActor: 'Program lead' });
    expect(screen.getByTestId('expanded-readonly-note')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
  });
});
