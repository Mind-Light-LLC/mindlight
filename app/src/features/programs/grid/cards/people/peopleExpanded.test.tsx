import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assertZeroBubbleOverflow } from '@features/widgets';
import { programsPageFixture } from '../../data/programsPageFixture';
import { STRESS_PROGRAM_NAME, drawExpanded } from '../expandedTestHarness';

const mocks = vi.hoisted(() => ({
  listPeople: vi.fn(),
  enrollPerson: vi.fn(),
  managePrograms: vi.fn(),
  acceptProposal: vi.fn(),
  openSidePortal: vi.fn(),
}));

vi.mock('@api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@api')>();
  return {
    ...real,
    programsApi: {
      ...real.programsApi,
      listPeople: (...args: unknown[]) => mocks.listPeople(...args),
      enrollPerson: (...args: unknown[]) => mocks.enrollPerson(...args),
    },
    managePrograms: (...args: unknown[]) => mocks.managePrograms(...args),
    fieldProposalReviewApi: {
      ...real.fieldProposalReviewApi,
      accept: (...args: unknown[]) => mocks.acceptProposal(...args),
    },
  };
});
vi.mock('@contexts/WorkspaceContext', () => ({ useWorkspace: () => ({ isFree: false }) }));
vi.mock('@features/phil', () => ({
  openSidePortal: (...args: unknown[]) => mocks.openSidePortal(...args),
}));

import { peopleCard } from './peopleCard';
import { intakeCard, waitlistCard } from './statusCards';

const NAMES_RE = /Maya|Omar|Rosa|Ivy|Confidential Survivor|example\.org/;

const ROSTER = [
  {
    id: 'p-maya',
    display_name: 'Maya Lin',
    email: 'maya@example.org',
    restricted: false,
    created_at: '2026-09-01T10:00:00Z',
    enrollments: [
      {
        id: 'enr-maya-1',
        program_id: 'prog-pantry',
        status: 'waitlisted',
        enrolled_at: '2026-09-02T10:00:00Z',
      },
    ],
  },
  // Duplicate personId should be deduplicated cleanly.
  {
    id: 'p-maya',
    display_name: 'Maya Lin',
    email: 'maya@example.org',
    restricted: false,
    created_at: '2026-09-01T10:00:00Z',
    enrollments: [
      {
        id: 'enr-maya-1',
        program_id: 'prog-pantry',
        status: 'waitlisted',
        enrolled_at: '2026-09-02T10:00:00Z',
      },
    ],
  },
  {
    id: 'p-omar',
    display_name: 'Omar Haddad',
    email: 'omar@example.org',
    restricted: true,
    created_at: '2026-09-05T10:00:00Z',
    enrollments: [
      {
        id: 'enr-omar-1',
        program_id: 'prog-mentors',
        status: 'waitlisted',
        enrolled_at: '2026-09-05T10:00:00Z',
      },
      {
        id: 'enr-omar-2',
        program_id: 'prog-pantry',
        status: 'referred',
        enrolled_at: '2026-09-06T10:00:00Z',
      },
    ],
  },
  {
    id: 'p-rosa',
    display_name: 'Rosa Diaz',
    email: 'rosa@example.org',
    restricted: false,
    created_at: '2026-09-08T10:00:00Z',
    enrollments: [
      {
        id: 'enr-rosa-1',
        program_id: 'prog-housing',
        status: 'referred',
        enrolled_at: '2026-09-08T10:00:00Z',
      },
    ],
  },
  {
    id: 'p-ivy',
    display_name: 'Ivy Chen',
    email: 'ivy@example.org',
    restricted: false,
    created_at: '2026-09-10T10:00:00Z',
    enrollments: [
      {
        id: 'enr-ivy-1',
        program_id: 'prog-pantry',
        status: 'active',
        enrolled_at: '2026-09-10T10:00:00Z',
      },
    ],
  },
];

function stressData() {
  const base = programsPageFixture({
    peopleServed: { active_people: 12450000, enrollments: 18900000, service_events: 42000000 },
  });
  return {
    ...base,
    programs: base.programs.map((p, idx) =>
      idx === 0 ? { ...p, name: STRESS_PROGRAM_NAME, budget: 12450000 } : p,
    ),
  };
}

beforeEach(() => {
  mocks.listPeople.mockResolvedValue({ data: { people: ROSTER }, error: null });
  mocks.managePrograms.mockResolvedValue({ data: { ok: true }, error: null });
  mocks.enrollPerson.mockResolvedValue({ data: { ok: true }, error: null });
  mocks.acceptProposal.mockResolvedValue({ data: { ok: true }, error: null });
});

afterEach(() => vi.clearAllMocks());

describe('waitlist expanded stencil (action-queue)', () => {
  it('renders deduplicated waitlist rows with confidentiality badge and promotes only after confirm', async () => {
    const onDataMutated = vi.fn();
    drawExpanded(waitlistCard, programsPageFixture(), { onDataMutated });

    expect(await screen.findByText('Maya Lin')).toBeInTheDocument();
    expect(screen.getAllByText('Maya Lin')).toHaveLength(1);
    expect(screen.getByText('Omar Haddad')).toBeInTheDocument();
    expect(screen.getByText('Confidential')).toBeInTheDocument();
    expect(screen.getByText('Restricted record')).toBeInTheDocument();

    const promoteButtons = screen.getAllByRole('button', { name: 'Promote to active' });
    fireEvent.click(promoteButtons[0]);
    expect(mocks.managePrograms).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Promote' }));
    await waitFor(() =>
      expect(mocks.managePrograms).toHaveBeenCalledWith({
        programAction: 'update_beneficiary',
        nonprofitId: 'org-fixture',
        data: { id: 'enr-maya-1', status: 'active' },
      }),
    );
    expect(onDataMutated).toHaveBeenCalledWith(['waitlist', 'people', 'enrolled']);
  });

  it('passes zero-bubble-overflow under stress names and huge counts', async () => {
    const { container } = drawExpanded(waitlistCard, stressData());
    expect(await screen.findByText('Maya Lin')).toBeInTheDocument();
    assertZeroBubbleOverflow(container);
  });

  it('shows counts only with zero names at summary visibility', async () => {
    drawExpanded(waitlistCard, programsPageFixture(), { visibility: 'summary' });
    expect(
      await screen.findByText('2 people waiting across 2 programs. Totals only.'),
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(NAMES_RE);
  });
});

describe('intake expanded stencil (kanban-board)', () => {
  it('renders referrals and field proposals, honors initialFilter, and confirms HMIS proposals via fieldProposalReviewApi', async () => {
    const onDataMutated = vi.fn();
    drawExpanded(intakeCard, programsPageFixture(), {
      initialFilter: { item: 'prog-housing' },
      onDataMutated,
    });

    expect(await screen.findByText('Rosa Diaz')).toBeInTheDocument();
    expect(screen.queryByText('Omar Haddad')).toBeNull();

    // Switch lens to All programs so Omar and field proposals are visible.
    fireEvent.click(screen.getByRole('button', { name: 'All programs' }));
    expect(await screen.findByText('Omar Haddad')).toBeInTheDocument();

    // Select a field proposal card and confirm via fieldProposalReviewApi.accept.
    const proposalButtons = screen.getAllByRole('button', { name: /Served dinner at the pantry/i });
    fireEvent.click(proposalButtons[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm outcome' }));
    expect(mocks.acceptProposal).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() =>
      expect(mocks.acceptProposal).toHaveBeenCalledWith({
        nonprofitId: 'org-fixture',
        proposalId: 'report-1',
        metricName: 'meals delivered',
        metricAchieved: 40,
        metricUnit: 'meals',
      }),
    );
    expect(onDataMutated).toHaveBeenCalledWith(['intake', 'field_reports']);
  });

  it('passes zero-bubble-overflow under stress names and huge counts', async () => {
    const { container } = drawExpanded(intakeCard, stressData());
    expect(await screen.findByText('Omar Haddad')).toBeInTheDocument();
    assertZeroBubbleOverflow(container);
  });

  it('shows counts only with zero names at summary visibility', async () => {
    drawExpanded(intakeCard, programsPageFixture(), { visibility: 'summary' });
    expect(
      await screen.findByText('2 people referred and 2 field proposals waiting. Totals only.'),
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(NAMES_RE);
  });
});

describe('people expanded stencil (graph-explorer)', () => {
  it('renders donut capacity rings per program, lens filters, confirmed referral, and waitlist navigation', async () => {
    const open = vi.fn();
    const onDataMutated = vi.fn();
    drawExpanded(peopleCard, programsPageFixture(), { open, onDataMutated });

    expect(await screen.findByTestId('expanded-graph-explorer')).toBeInTheDocument();
    expect(screen.getByText('Participants')).toBeInTheDocument();
    expect(screen.getByText('Confidential')).toBeInTheDocument();

    // Filter to Youth Mentoring via lens chip.
    fireEvent.click(screen.getByRole('button', { name: 'Youth Mentoring' }));
    expect(screen.getByText('Other programs')).toBeInTheDocument();

    // Trigger cross-program referral: must require confirm.
    const referBtn = screen.getByRole('button', { name: /Refer to/i });
    fireEvent.click(referBtn);
    expect(mocks.enrollPerson).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Refer' }));
    await waitFor(() =>
      expect(mocks.enrollPerson).toHaveBeenCalledWith('org-fixture', {
        personId: 'p-omar',
        programId: 'prog-housing',
        status: 'referred',
        referredFromEnrollmentId: 'enr-omar-1',
        notes: null,
      }),
    );
    expect(onDataMutated).toHaveBeenCalledWith(['people', 'intake']);

    // Cross-card navigation uses ctx.open.
    fireEvent.click(screen.getByRole('button', { name: 'View waitlist' }));
    expect(open).toHaveBeenCalledWith('waitlist');
  });

  it('passes zero-bubble-overflow under stress names and huge counts', async () => {
    const { container } = drawExpanded(peopleCard, stressData());
    expect(await screen.findByTestId('expanded-graph-explorer')).toBeInTheDocument();
    assertZeroBubbleOverflow(container);
  });

  it('shows server 30-day totals only with zero names at summary visibility', () => {
    drawExpanded(peopleCard, programsPageFixture(), { visibility: 'summary' });
    expect(
      screen.getByText(
        '57 people served in the last 30 days across 63 enrollments and 140 services. Totals only.',
      ),
    ).toBeInTheDocument();
    expect(mocks.listPeople).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toMatch(NAMES_RE);
  });
});
