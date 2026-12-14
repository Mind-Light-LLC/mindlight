/**
 * Per-card expanded stencil contract, zero-bubble-overflow stress tests, summary
 * visibility redaction, and human sign-off governance tests for all 11 Grants cards.
 * No em dashes.
 */
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditEvent, GrantApplicationMilestone, PhilGrantPlaybookRow } from '@api';
import {
  ExpandedStencilSurface,
  assertZeroBubbleOverflow,
  type CardModule,
  type ExpandedStencilContext,
} from '@features/widgets';
import type { EnrichedApplicationRow, PortfolioData } from '../workspace-v2/hooks/usePortfolioData';
import type { AnswerLibraryEntry } from '../workspace-v2/portfolio/answerLibraryModel';
import { GRANTS_CARD_MODULES } from './cardRegistry';
import { GrantsPageDataValue, type GrantsPageData } from './data/GrantsPageDataProvider';
import { GrantsOpenLinkProvider } from './openLink';

const mockRecordApproval = vi.fn();
const mockUpdateApplication = vi.fn();
const mockListPlaybooks = vi.fn<() => Promise<PhilGrantPlaybookRow[]>>();
const mockListAuditForOrg =
  vi.fn<(orgId: string) => Promise<{ data: AuditEvent[]; error: { message: string } | null }>>();

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'user-1', email: 'ed@org.org' },
    profile: { full_name: 'Elena Diaz' },
  }),
}));

vi.mock('@api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@api')>();
  return {
    ...real,
    api: {
      ...real.api,
      supabase: {
        ...real.api?.supabase,
        auth: {
          getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } } }),
        },
      },
    },
    grantApprovalsApi: {
      ...real.grantApprovalsApi,
      recordEvent: (...args: unknown[]) => mockRecordApproval(...args),
    },
    grantsApi: {
      ...real.grantsApi,
      updateApplication: (...args: unknown[]) => mockUpdateApplication(...args),
    },
    listActiveGrantPlaybooks: () => mockListPlaybooks(),
    grantAuditEventsApi: {
      ...real.grantAuditEventsApi,
      listForOrg: (orgId: string) => mockListAuditForOrg(orgId),
    },
  };
});

const STRESS_TITLE =
  'California Statewide Community Youth Stabilization and Multi-Year Capital Resilience Initiative 2026';
const STRESS_FUNDER =
  'San Francisco Bay Area Regional Philanthropic Endowment and Civic Equity Foundation';

const NOW = new Date();
const inDays = (days: number) =>
  new Date(NOW.getTime() + days * 86_400_000).toISOString().slice(0, 10);
const READY = { state: 'ready', error: null } as const;

function makeApp(id: string, fields: Partial<EnrichedApplicationRow> = {}): EnrichedApplicationRow {
  return {
    id,
    nonprofit_id: 'np-1',
    grant_opportunity_id: `opp-${id}`,
    status: 'in_progress',
    amount_requested: 125_000,
    reminder_date: inDays(10),
    grant_opportunity: {
      title: `Grant ${id}`,
      funder_name: `Funder ${id}`,
      deadline: inDays(14),
    },
    ...fields,
  } as EnrichedApplicationRow;
}

function buildPageData(stress = false, canSignOff = true): GrantsPageData {
  const titlePrefix = stress ? STRESS_TITLE : 'Neighborhood Youth';
  const funderName = stress ? STRESS_FUNDER : 'Bay Community Foundation';
  const applications: EnrichedApplicationRow[] = [
    makeApp('draft-1', {
      status: 'in_progress',
      phil_drafted_at: `${inDays(-2)}T12:00:00Z`,
      updated_at: `${inDays(0)}T12:00:00Z`,
      amount_requested: 250_000,
      grant_opportunity: {
        title: `${titlePrefix} Operating Grant`,
        funder_name: funderName,
        deadline: inDays(6),
      },
      question_answers: {
        statement_of_need: {
          content: 'Serving 420 local families each quarter.',
          status: 'drafting',
        },
      },
    }),
    makeApp('match-1', {
      status: 'saved',
      reminder_date: inDays(12),
      amount_requested: 75_000,
      grant_opportunity: {
        title: `${titlePrefix} Saved Match`,
        funder_name: funderName,
        deadline: inDays(12),
      },
    }),
    makeApp('award-1', {
      status: 'awarded',
      amount_awarded: 180_000,
      decision_date: inDays(-30),
      notes: 'Program Restricted · Report due 2026-12-31',
      grant_opportunity: {
        title: `${titlePrefix} Multi-Year Award`,
        funder_name: funderName,
        deadline: null,
      },
    }),
    makeApp('decline-1', {
      status: 'declined',
      decision_date: inDays(-14),
      notes: 'Strong community alignment; reapply in spring cycle.',
      grant_opportunity: {
        title: `${titlePrefix} Declined Proposal`,
        funder_name: funderName,
        deadline: null,
      },
    }),
  ];

  const milestones: GrantApplicationMilestone[] = [
    {
      id: 'ms-1',
      nonprofit_id: 'np-1',
      application_id: 'award-1',
      title: stress ? `${STRESS_TITLE} Quarterly Compliance Milestone` : 'Interim Narrative Report',
      description: 'Restriction: Program Restricted',
      due_date: inDays(9),
      status: 'pending',
      sort_order: 0,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
  ];

  const libraryCurrent: AnswerLibraryEntry[] = [
    {
      id: 'ans-1',
      label: stress ? `${STRESS_TITLE} Organizational Capacity Statement` : 'Mission and Capacity',
      text: 'Verified community track record across 12 neighborhoods with audited financial controls.',
      supersededAt: null,
      supersedeKind: null,
      wordCount: 11,
      reuseCount: 4,
    },
  ];

  return {
    nonprofitId: 'np-1',
    applications,
    roster: [],
    milestones,
    library: { current: libraryCurrent, history: [] },
    viewer: { canSignOff },
    reads: { applications: READY, roster: READY, milestones: READY, library: READY },
    portfolio: {
      applications,
      roster: [],
      loading: false,
      applicationsError: null,
      rosterError: null,
      refetch: vi.fn(),
    } as unknown as PortfolioData,
    retry: vi.fn(),
  };
}

function renderExpanded(
  mod: CardModule,
  opts: {
    stress?: boolean;
    visibility?: 'full' | 'summary';
    readOnlyActor?: string | null;
    canSignOff?: boolean;
  } = {},
) {
  expect(mod.expanded).toBeDefined();
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const context: ExpandedStencilContext = {
    card: mod.card,
    page: 'grants',
    visibility: opts.visibility ?? 'full',
    orgKey: 'np-1',
    collapse: vi.fn(),
    open: vi.fn(),
    onDataMutated: vi.fn(),
    readOnlyActor: opts.readOnlyActor ?? null,
  };
  return render(
    <QueryClientProvider client={qc}>
      <GrantsPageDataValue value={buildPageData(opts.stress, opts.canSignOff ?? true)}>
        <GrantsOpenLinkProvider link={null}>
          <ExpandedStencilSurface
            stencil={mod.expanded!}
            context={context}
            title={mod.card.title}
            icon={mod.icon}
            page="grants"
            motion="settled"
          />
        </GrantsOpenLinkProvider>
      </GrantsPageDataValue>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockRecordApproval.mockResolvedValue({ data: { id: 'ev-1' }, error: null });
  mockUpdateApplication.mockResolvedValue({ data: { id: 'draft-1' }, error: null });
  mockListPlaybooks.mockResolvedValue([
    {
      id: 'pb-1',
      slug: 'california-foundations',
      version: 2,
      title: STRESS_TITLE,
      body: 'Require named leadership review and reconciled line-item budget before submission.',
      is_active: true,
      created_by: null,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-06-01T00:00:00Z',
    },
  ]);
  mockListAuditForOrg.mockResolvedValue({
    data: [
      {
        id: 'aud-1',
        applicationId: 'draft-1',
        eventType: 'approval',
        summary: `Approved ${STRESS_TITLE}`,
        actorId: 'user-1',
        detail: null,
        orderIndex: 1,
        createdAt: '2026-06-02T10:00:00Z',
      },
    ],
    error: null,
  });
});

describe('Grants expanded stencils (all 11 cards)', () => {
  it.each(GRANTS_CARD_MODULES.map((m) => [m.card.key, m] as const))(
    'renders %s through ExpandedStencilSurface with zero bubble overflow under stress text',
    async (_key, mod) => {
      renderExpanded(mod, { stress: true });
      const layer = screen.getByTestId('expanded-stencil-layer');
      expect(layer.querySelector(`[data-expanded-kind="${mod.expanded!.kind}"]`)).not.toBeNull();
      await waitFor(() => {
        expect(screen.getByTestId('expanded-stencil-card')).toBeInTheDocument();
      });
      assertZeroBubbleOverflow(layer);
    },
  );

  it('enforces human confirmation before recording grant sign-off approval', async () => {
    const approvalsMod = GRANTS_CARD_MODULES.find((m) => m.card.key === 'approvals')!;
    renderExpanded(approvalsMod);
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(mockRecordApproval).not.toHaveBeenCalled();
    const confirmGroup = screen.getByRole('group', {
      name: /Approve "Neighborhood Youth Operating Grant"/,
    });
    fireEvent.click(within(confirmGroup).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(mockRecordApproval).toHaveBeenCalledTimes(1));
    expect(mockUpdateApplication).toHaveBeenCalledTimes(1);
  });

  it('hides sign-off write buttons for read-only viewers and shows who can act', () => {
    const approvalsMod = GRANTS_CARD_MODULES.find((m) => m.card.key === 'approvals')!;
    renderExpanded(approvalsMod, { readOnlyActor: 'Leadership', canSignOff: false });
    expect(screen.getByTestId('expanded-readonly-note')).toHaveTextContent(
      'Audit read-only view. Leadership can act on this card.',
    );
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Request revision' })).toBeNull();
  });

  it('redacts grant titles and funder names at summary visibility', () => {
    const approvalsMod = GRANTS_CARD_MODULES.find((m) => m.card.key === 'approvals')!;
    renderExpanded(approvalsMod, { visibility: 'summary' });
    expect(screen.queryByText(/Neighborhood Youth/)).toBeNull();
    expect(screen.queryByText(/Bay Community Foundation/)).toBeNull();
  });
});
