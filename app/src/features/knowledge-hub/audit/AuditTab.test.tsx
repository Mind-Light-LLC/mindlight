import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { pickCalendarDate } from '@components/ui/pickCalendarDate';

const listOrgActivity = vi.fn();
const getOrgActivityDetail = vi.fn();
const executeWorkItem = vi.fn();
const rejectWorkItem = vi.fn();
const triggerDownload = vi.fn();

vi.mock('@lib/export/pdfHelpers', () => ({
  triggerDownload: (...args: unknown[]) => triggerDownload(...args),
}));

vi.mock('@api', () => ({
  orgActivityApi: {
    listOrgActivity: (...args: unknown[]) => listOrgActivity(...args),
    getOrgActivityDetail: (...args: unknown[]) => getOrgActivityDetail(...args),
  },
  intelligenceApi: {
    getWorkItemById: vi.fn(async () => ({ data: { id: 'wi-1', draft_action: {} }, error: null })),
    logAction: vi.fn(async () => ({ data: null, error: null })),
  },
  assistantActions: {
    executeWorkItem: (...args: unknown[]) => executeWorkItem(...args),
    rejectWorkItem: (...args: unknown[]) => rejectWorkItem(...args),
  },
}));

vi.mock('@lib/monitoring', () => ({ trackEvent: vi.fn() }));

vi.mock('@features/phil', async () => {
  const navigation = await vi.importActual<Record<string, unknown>>('../../phil/shell/navigation');
  return navigation;
});

import { AuditTab } from './AuditTab';
import type { OrgActivityRow } from '@api';

function makeRow(id: string, overrides: Partial<OrgActivityRow> = {}): OrgActivityRow {
  return {
    id,
    source: 'audit',
    occurredAt: '2026-07-01T00:00:00Z',
    actionName: 'grant_submit',
    targetType: null,
    targetId: null,
    status: null,
    capabilityKey: null,
    actor: null,
    isAgent: false,
    ...overrides,
  };
}

const pendingRow = makeRow('g-1', {
  source: 'governance',
  actionName: 'work_item_create',
  targetType: 'phil_work_items',
  targetId: 'wi-1',
  status: 'pending_approval',
});

function renderTab({ canManage = true, initialFilter = 'all' as const } = {}) {
  render(
    <AuditTab
      isOpen
      nonprofitId="org-1"
      canManage={canManage}
      currentUserId="user-1"
      currentMember={{ profile_id: 'user-1', role: 'owner' }}
      initialFilter={initialFilter}
      setActiveTab={vi.fn()}
    />,
  );
}

describe('AuditTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    executeWorkItem.mockResolvedValue({ success: true, executedActionName: 'noop' });
    rejectWorkItem.mockResolvedValue({ data: null, error: null });
    getOrgActivityDetail.mockResolvedValue({
      data: { row: makeRow('a-1'), output: { kind: 'none' } },
      error: null,
    });
  });

  it('renders feed rows and appends more on Load more', async () => {
    listOrgActivity
      .mockResolvedValueOnce({
        data: { rows: [makeRow('a-1'), makeRow('a-2')], nextCursor: { g: null, a: 'c' } },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { rows: [makeRow('a-3')], nextCursor: null },
        error: null,
      });
    renderTab();
    await waitFor(() =>
      expect(screen.getAllByText('Submitted a grant application')).toHaveLength(2),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    await waitFor(() =>
      expect(screen.getAllByText('Submitted a grant application')).toHaveLength(3),
    );
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
  });

  it('shows Approve and Reject on the Pending filter for approvers only', async () => {
    listOrgActivity.mockResolvedValue({
      data: { rows: [pendingRow], nextCursor: null },
      error: null,
    });
    renderTab({ initialFilter: 'pending' });
    expect(await screen.findByRole('button', { name: 'Approve & run' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Approve & run' }));
    await waitFor(() => expect(executeWorkItem).toHaveBeenCalledWith('wi-1', { userId: 'user-1' }));
  });

  it('hides Approve and Reject from non-approvers', async () => {
    listOrgActivity.mockResolvedValue({
      data: { rows: [pendingRow], nextCursor: null },
      error: null,
    });
    renderTab({ canManage: false, initialFilter: 'pending' });
    await screen.findByText('Drafted work for approval');
    expect(screen.queryByRole('button', { name: 'Approve & run' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Not now' })).toBeNull();
  });

  it('switches filters and resets the feed', async () => {
    listOrgActivity.mockResolvedValue({ data: { rows: [], nextCursor: null }, error: null });
    renderTab();
    await waitFor(() => expect(listOrgActivity).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Mine' }));
    await waitFor(() =>
      expect(listOrgActivity).toHaveBeenLastCalledWith(
        expect.objectContaining({ scope: 'mine', cursor: null }),
      ),
    );
  });

  it('opens the detail view for a row and returns', async () => {
    listOrgActivity.mockResolvedValue({
      data: { rows: [makeRow('a-1')], nextCursor: null },
      error: null,
    });
    renderTab();
    fireEvent.click(await screen.findByText('Submitted a grant application'));
    await waitFor(() =>
      expect(getOrgActivityDetail).toHaveBeenCalledWith({
        nonprofitId: 'org-1',
        source: 'audit',
        id: 'a-1',
      }),
    );
    expect(await screen.findByText('No output on record for this activity.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to activity' }));
    expect(screen.queryByText('No output on record for this activity.')).toBeNull();
  });

  it('states the retention window honestly', async () => {
    listOrgActivity.mockResolvedValue({ data: { rows: [], nextCursor: null }, error: null });
    renderTab();
    expect(await screen.findByText(/Showing activity on record\./)).toBeInTheDocument();
  });

  it('exports the audit log as CSV filtered by date range', async () => {
    listOrgActivity.mockResolvedValue({
      data: {
        rows: [
          makeRow('a-1', { occurredAt: '2026-07-01T12:00:00Z' }),
          makeRow('a-2', { occurredAt: '2026-08-15T12:00:00Z', actionName: 'program_create' }),
        ],
        nextCursor: null,
      },
      error: null,
    });
    renderTab();
    await screen.findByText('Submitted a grant application');
    pickCalendarDate(screen.getByLabelText('Export from date'), '2026-08-01');
    pickCalendarDate(screen.getByLabelText('Export to date'), '2026-08-31');
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(triggerDownload).toHaveBeenCalledWith(
      expect.stringContaining('2026-08-15T12:00:00Z'),
      'who-did-what-org-1.csv',
      'text/csv;charset=utf-8',
    );
    const csvArg = String(triggerDownload.mock.calls[0]?.[0] ?? '');
    expect(csvArg).not.toContain('2026-07-01T12:00:00Z');
  });
});
