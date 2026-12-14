import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { OrgActivityRow } from '@api';
import { TodaySinceLastLooked } from './TodaySinceLastLooked';

const listActivityMock = vi.fn();

vi.mock('@api', () => ({
  orgActivityApi: {
    listOrgActivity: (...args: unknown[]) => listActivityMock(...args),
  },
}));

function activityRows(count: number): OrgActivityRow[] {
  return Array.from({ length: count }, (_, index): OrgActivityRow => ({
    id: `act-${index + 1}`,
    source: 'governance',
    occurredAt: '2026-10-29T14:42:00Z',
    actionName: 'phil.draft_grant_answer',
    targetType: null,
    targetId: null,
    status: 'executed',
    capabilityKey: null,
    actor: null,
    isAgent: true,
  }));
}

function respondWith(rows: OrgActivityRow[], nextCursor: { g: string; a: null } | null = null) {
  listActivityMock.mockResolvedValue({ data: { rows, nextCursor }, error: null });
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('TodaySinceLastLooked', () => {
  it('shows every row and no hidden count when the feed fits the preview', async () => {
    respondWith(activityRows(4));
    const setActiveTab = vi.fn();
    render(<TodaySinceLastLooked nonprofitId="org-1" setActiveTab={setActiveTab} />);

    expect(await screen.findByTestId('today-since-row-act-4')).toBeInTheDocument();
    expect(screen.getByTestId('today-since-row-act-1')).toBeInTheDocument();
    expect(screen.queryByTestId('today-since-hidden-count')).toBeNull();
    expect(listActivityMock).toHaveBeenCalledWith({ nonprofitId: 'org-1', limit: 6 });

    fireEvent.click(screen.getByRole('button', { name: 'Open the thread' }));
    expect(setActiveTab).toHaveBeenCalledWith('phil');
  });

  it('counts the loaded rows the preview hides', async () => {
    respondWith(activityRows(6));
    render(<TodaySinceLastLooked nonprofitId="org-1" setActiveTab={vi.fn()} />);

    expect(await screen.findByTestId('today-since-hidden-count')).toHaveTextContent('2 more.');
    expect(screen.getByTestId('today-since-row-act-4')).toBeInTheDocument();
    expect(screen.queryByTestId('today-since-row-act-5')).toBeNull();
  });

  it('says at least when the feed has older rows past the page it returned', async () => {
    respondWith(activityRows(6), { g: '2026-10-28T09:00:00Z', a: null });
    render(<TodaySinceLastLooked nonprofitId="org-1" setActiveTab={vi.fn()} />);

    expect(await screen.findByTestId('today-since-hidden-count')).toHaveTextContent(
      'At least 2 more.',
    );
  });
});
