import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import type { ApprovalEvent } from '@api';

/**
 * ReviewApprovalPanel renders the four-role chain, the event history in order, and
 * a permission-gated sign-off control. `useGrantApprovals`, `useWorkspace`, and
 * `useAuth` are mocked so no QueryClientProvider or real context is needed. The
 * approval flag, the `@api` transport, and the Phil approve-strip are mocked so the
 * flag-ON approve/dismiss staging can be exercised without the real Phil barrel.
 */

// Hoisted handles so the mock factories (hoisted above imports) can reference them.
const { commitMock, listSectionsMock, computePackageHashMock, flagState } = vi.hoisted(() => ({
  commitMock: vi.fn(),
  listSectionsMock: vi.fn(),
  computePackageHashMock: vi.fn((_input: unknown) => 'abcd1234'),
  flagState: { on: false },
}));

vi.mock('@api', () => ({
  intelligenceApi: { commitGrantApproval: commitMock },
  grantsApi: { listSections: (appId: string) => listSectionsMock(appId) },
}));

vi.mock('./grantApprovalPhilFlag', () => ({
  isGrantApprovalPhilEnabled: () => flagState.on,
}));

vi.mock('@/features/phil', async () => {
  const React = await import('react');
  return {
    PhilArtifactApprovalStrip: (props: {
      onApprove?: () => void;
      onDismiss: () => void;
      busy?: boolean;
      error?: string | null;
    }) =>
      React.createElement(
        'div',
        null,
        React.createElement(
          'button',
          {
            type: 'button',
            'data-testid': 'phil-artifact-approve',
            disabled: props.busy,
            onClick: props.onApprove,
          },
          'approve',
        ),
        React.createElement(
          'button',
          { type: 'button', 'data-testid': 'phil-artifact-dismiss', onClick: props.onDismiss },
          'dismiss',
        ),
        props.error
          ? React.createElement('span', { 'data-testid': 'phil-artifact-error' }, props.error)
          : null,
      ),
  };
});

const recordEvent = vi.fn();
const lock = vi.fn();
const hookState: {
  events: ApprovalEvent[];
  loading: boolean;
  error: string | null;
} = { events: [], loading: false, error: null };
const versionsState: { versions: unknown[] } = { versions: [] };

const workspaceState = { nonprofitId: 'org1', isAdminOrFounder: true };

vi.mock('../../hooks/useGrantApprovals', () => ({
  useGrantApprovals: () => ({
    events: hookState.events,
    loading: hookState.loading,
    error: hookState.error,
    refetch: vi.fn(),
    recordEvent,
    saving: false,
  }),
}));

vi.mock('../../hooks/useGrantPackageVersions', () => ({
  useGrantPackageVersions: () => ({
    versions: versionsState.versions,
    loading: false,
    error: null,
    refetch: vi.fn(),
    lock,
    saving: false,
  }),
}));

vi.mock('../export', () => ({
  computePackageHash: (input: unknown) => computePackageHashMock(input),
  shortPackageHash: (hash: string) => hash.slice(0, 12),
}));

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => workspaceState,
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'user-1' } }),
}));

import ReviewApprovalPanel from './ReviewApprovalPanel';

/** Approve every required role so the reducer reports readiness 'approved'. */
function allApprovedEvents(): ApprovalEvent[] {
  return [
    event('grants_lead', 'approved', '2026-07-04T00:00:00.000Z'),
    event('program', 'approved', '2026-07-04T00:01:00.000Z'),
    event('finance', 'approved', '2026-07-04T00:02:00.000Z'),
    event('executive', 'approved', '2026-07-04T00:03:00.000Z'),
  ];
}

function event(
  role: ApprovalEvent['reviewerRole'],
  decision: ApprovalEvent['decision'],
  createdAt: string,
  note = '',
): ApprovalEvent {
  return {
    id: `${role}-${createdAt}`,
    applicationId: 'app1',
    reviewerRole: role,
    decision,
    note,
    actorId: 'user-1',
    orderIndex: 0,
    createdAt,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  hookState.events = [];
  hookState.loading = false;
  hookState.error = null;
  versionsState.versions = [];
  workspaceState.isAdminOrFounder = true;
  workspaceState.nonprofitId = 'org1';
  flagState.on = false;
  commitMock.mockReset();
  listSectionsMock.mockReset();
  listSectionsMock.mockResolvedValue({ data: [], error: null });
  computePackageHashMock.mockReset();
  computePackageHashMock.mockImplementation(() => 'abcd1234');
});

describe('ReviewApprovalPanel', () => {
  it('renders the honest empty state and the four-role chain when there are no events', () => {
    render(<ReviewApprovalPanel applicationId="app1" />);
    expect(screen.getByTestId('review-panel')).toBeInTheDocument();
    expect(screen.getByText(/No sign-off has been recorded yet/i)).toBeInTheDocument();
    expect(screen.getByTestId('approval-role-grants_lead')).toBeInTheDocument();
    expect(screen.getByTestId('approval-role-executive')).toBeInTheDocument();
  });

  it('renders per-role status pills and the last note', () => {
    hookState.events = [
      event('finance', 'approved', '2026-07-04T00:00:00.000Z', 'Budget checks out.'),
    ];
    render(<ReviewApprovalPanel applicationId="app1" />);
    const financeRow = screen.getByTestId('approval-role-finance');
    expect(financeRow).toHaveTextContent('Approved');
    expect(financeRow).toHaveTextContent('Budget checks out.');
  });

  it('renders the event history in order', () => {
    hookState.events = [
      event('grants_lead', 'approved', '2026-07-04T00:00:00.000Z'),
      event('finance', 'changes_requested', '2026-07-04T01:00:00.000Z', 'Needs a line item.'),
    ];
    render(<ReviewApprovalPanel applicationId="app1" />);
    const items = screen.getByTestId('approval-history').querySelectorAll('li');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Grants lead');
    expect(items[1]).toHaveTextContent('Finance');
    expect(items[1]).toHaveTextContent('Needs a line item.');
  });

  it('disables the sign-off control when the member cannot sign off', () => {
    workspaceState.isAdminOrFounder = false;
    render(<ReviewApprovalPanel applicationId="app1" />);
    expect(screen.getByRole('button', { name: /Record sign-off/i })).toBeDisabled();
    expect(screen.getByText(/Only a leadership team member/i)).toBeInTheDocument();
  });

  it('records an event when a leadership member submits the sign-off', () => {
    render(<ReviewApprovalPanel applicationId="app1" />);
    const form = screen.getByRole('form', { name: /Record a sign-off/i });
    fireEvent.click(within(form).getByLabelText('Reviewer role'));
    fireEvent.click(within(form).getByText('Finance'));
    fireEvent.change(within(form).getByLabelText('Note'), { target: { value: 'Looks good.' } });
    fireEvent.submit(form);
    expect(recordEvent).toHaveBeenCalledTimes(1);
    expect(recordEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        application_id: 'app1',
        nonprofit_id: 'org1',
        reviewer_role: 'finance',
        decision: 'approved',
        note: 'Looks good.',
        actor_id: 'user-1',
      }),
    );
  });

  it('flag OFF: a sign-off commits directly through recordEvent with no approve-strip', () => {
    render(<ReviewApprovalPanel applicationId="app1" />);
    const form = screen.getByRole('form', { name: /Record a sign-off/i });
    fireEvent.submit(form);
    expect(recordEvent).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('pending-phil-approval')).not.toBeInTheDocument();
    expect(commitMock).not.toHaveBeenCalled();
  });

  it('flag ON: a sign-off stages the strip without writing; Approve commits and clears it', async () => {
    flagState.on = true;
    commitMock.mockResolvedValue({ data: { recorded: true }, error: null });
    render(<ReviewApprovalPanel applicationId="app1" />);

    const form = screen.getByRole('form', { name: /Record a sign-off/i });
    fireEvent.submit(form);

    // Staged, not committed: strip shows and nothing was written yet.
    expect(screen.getByTestId('pending-phil-approval')).toBeInTheDocument();
    expect(commitMock).not.toHaveBeenCalled();
    expect(recordEvent).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('phil-artifact-approve'));

    await waitFor(() => expect(commitMock).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.queryByTestId('pending-phil-approval')).not.toBeInTheDocument(),
    );
    // The Phil path never touches the E1 direct insert.
    expect(recordEvent).not.toHaveBeenCalled();
  });

  it('flag ON: Dismiss discards the staged sign-off with no write', () => {
    flagState.on = true;
    render(<ReviewApprovalPanel applicationId="app1" />);

    const form = screen.getByRole('form', { name: /Record a sign-off/i });
    fireEvent.submit(form);
    expect(screen.getByTestId('pending-phil-approval')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('phil-artifact-dismiss'));

    expect(screen.queryByTestId('pending-phil-approval')).not.toBeInTheDocument();
    expect(commitMock).not.toHaveBeenCalled();
    expect(recordEvent).not.toHaveBeenCalled();
  });

  it('disables the lock control when not all required roles have approved', () => {
    hookState.events = [event('grants_lead', 'approved', '2026-07-04T00:00:00.000Z')];
    render(<ReviewApprovalPanel applicationId="app1" />);
    expect(screen.getByRole('button', { name: /Lock package/i })).toBeDisabled();
    expect(screen.getByText(/Awaiting approval from/i)).toBeInTheDocument();
  });

  it('enables the lock control and records a version once every role has approved', () => {
    hookState.events = allApprovedEvents();
    render(<ReviewApprovalPanel applicationId="app1" questionAnswers={{ q1: 'a' }} />);
    const button = screen.getByRole('button', { name: /Lock package/i });
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(lock).toHaveBeenCalledTimes(1);
    expect(lock).toHaveBeenCalledWith(
      expect.objectContaining({
        package_hash: 'abcd1234',
        answers_snapshot: { q1: 'a' },
        approval_summary: expect.objectContaining({ readiness: 'approved' }),
      }),
    );
  });

  it('renders the locked-version history after a lock', () => {
    hookState.events = allApprovedEvents();
    versionsState.versions = [
      {
        id: 'v1',
        applicationId: 'app1',
        version: 1,
        packageHash: 'abcd1234beef',
        lockedBy: 'user-1',
        lockedAt: '2026-07-04T00:00:00Z',
        answersSnapshot: null,
        approvalSummary: null,
        orderIndex: 0,
        createdAt: '2026-07-04T00:00:00Z',
      },
    ];
    render(<ReviewApprovalPanel applicationId="app1" />);
    expect(screen.getByTestId('package-version-1')).toHaveTextContent('Version 1');
  });

  it('counts canonical grant_application_sections drafts in advisory and includes them in the locked package snapshot', async () => {
    hookState.events = allApprovedEvents();
    computePackageHashMock.mockImplementation(() => 'sec-hash-99');
    listSectionsMock.mockResolvedValue({
      data: [
        {
          id: 'sec-need',
          order_index: 0,
          draft_content: 'We serve 400 families across Alameda County.',
        },
        {
          id: 'sec-empty',
          order_index: 1,
          draft_content: '   ',
        },
        {
          id: 'sec-budget',
          order_index: 2,
          draft_content: 'Direct program staffing and food distribution.',
        },
      ],
      error: null,
    });

    render(<ReviewApprovalPanel applicationId="app1" />);

    await waitFor(() =>
      expect(screen.getByTestId('package-lock-advisory')).toHaveTextContent(
        '2 answered field(s) will be captured in this version.',
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: /Lock package/i }));

    const expectedSnapshot = {
      'sec-need': {
        content: 'We serve 400 families across Alameda County.',
        word_count: 7,
      },
      'sec-budget': {
        content: 'Direct program staffing and food distribution.',
        word_count: 6,
      },
    };
    expect(computePackageHashMock).toHaveBeenCalledWith(expectedSnapshot);
    expect(lock).toHaveBeenCalledWith(
      expect.objectContaining({
        package_hash: 'sec-hash-99',
        answers_snapshot: expectedSnapshot,
        approval_summary: expect.objectContaining({ readiness: 'approved' }),
      }),
    );
  });

  it('preserves explicit questionAnswers while filling missing or blank entries from canonical sections', async () => {
    hookState.events = allApprovedEvents();
    listSectionsMock.mockResolvedValue({
      data: [
        { id: 'sec-need', order_index: 0, draft_content: 'Canonical need draft' },
        { id: 'sec-outcomes', order_index: 1, draft_content: 'Tracked quarterly in Mind Light' },
      ],
      error: null,
    });

    render(
      <ReviewApprovalPanel
        applicationId="app1"
        questionAnswers={{
          'sec-need': { content: 'Caller override draft', word_count: 3 },
          'sec-outcomes': { content: '', word_count: 0 },
        }}
      />,
    );

    await waitFor(() =>
      expect(screen.getByTestId('package-lock-advisory')).toHaveTextContent(
        '2 answered field(s) will be captured in this version.',
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: /Lock package/i }));
    expect(lock).toHaveBeenCalledWith(
      expect.objectContaining({
        answers_snapshot: {
          'sec-need': { content: 'Caller override draft', word_count: 3 },
          'sec-outcomes': { content: 'Tracked quarterly in Mind Light', word_count: 5 },
        },
      }),
    );
  });
});
