import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

vi.mock('@api', () => ({
  boardItemsApi: { list: vi.fn() },
  capabilityRoutesApi: { load: vi.fn() },
  fieldProposalReviewApi: { listPending: vi.fn() },
  orgAssertionsApi: { listOrgRecordFacts: vi.fn() },
  outboundMessagesApi: { listForNonprofit: vi.fn() },
}));
vi.mock('@features/outbound', () => ({ isOutboundApprovalEnabled: vi.fn() }));

import {
  boardItemsApi,
  capabilityRoutesApi,
  fieldProposalReviewApi,
  orgAssertionsApi,
  outboundMessagesApi,
} from '@api';
import { isOutboundApprovalEnabled } from '@features/outbound';
import {
  TeamPageDataProvider,
  TeamPageDataValue,
  useTeamPageData,
} from './TeamPageDataProvider';
import { teamPageFixture } from './teamPageFixture';

type ProviderProps = React.ComponentProps<typeof TeamPageDataProvider>;

const page = teamPageFixture();
const listBoard = vi.mocked(boardItemsApi.list);
const loadRouting = vi.mocked(capabilityRoutesApi.load);
const listFacts = vi.mocked(orgAssertionsApi.listOrgRecordFacts);
const listFieldReports = vi.mocked(fieldProposalReviewApi.listPending);
const listOutbound = vi.mocked(outboundMessagesApi.listForNonprofit);

const answer = <T,>(data: T) => ({ data, error: null }) as never;
const refuse = (message: string) => ({ data: null, error: new Error(message) }) as never;

function renderPage(props: Partial<ProviderProps> = {}) {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <TeamPageDataProvider
      nonprofitId="np-1"
      team={page.team}
      invitations={page.invitations}
      userId="u-1"
      orgRecordVisible
      fieldReportsEnabled
      {...props}
    >
      {children}
    </TeamPageDataProvider>
  );
  return renderHook(() => useTeamPageData(), { wrapper });
}

const states = (data: ReturnType<typeof useTeamPageData>) =>
  Object.values(data.reads).map((read) => read.state);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(isOutboundApprovalEnabled).mockReturnValue(false);
  listBoard.mockResolvedValue(answer(page.board));
  loadRouting.mockResolvedValue(answer(page.routing));
  listFacts.mockResolvedValue(answer(page.orgFacts));
  listFieldReports.mockResolvedValue(answer({ proposals: page.fieldReports }));
  listOutbound.mockResolvedValue(answer([{ status: 'staged' }, { status: 'sent' }]));
});

describe('TeamPageDataProvider', () => {
  it('starts loading, then holds what each of today reads answered, read once', async () => {
    const { result } = renderPage();
    expect(states(result.current)).toEqual(['loading', 'loading', 'loading', 'loading']);
    expect(result.current.board).toBeNull();
    await waitFor(() =>
      expect(states(result.current)).toEqual(['ready', 'ready', 'ready', 'ready']),
    );
    expect(result.current).toMatchObject({
      nonprofitId: 'np-1',
      userId: 'u-1',
      team: page.team,
      invitations: page.invitations,
      board: page.board,
      routing: page.routing,
      orgFacts: page.orgFacts,
      fieldReports: page.fieldReports,
      pendingOutbound: 0,
    });
    for (const read of [listBoard, loadRouting, listFacts, listFieldReports]) {
      expect(read).toHaveBeenCalledTimes(1);
      expect(read).toHaveBeenCalledWith('np-1');
    }
    expect(listOutbound).not.toHaveBeenCalled();
  });

  it('never reads the record or field reports when their gates are off', async () => {
    const { result } = renderPage({
      orgRecordVisible: false,
      fieldReportsEnabled: false,
      userId: undefined,
    });
    await waitFor(() =>
      expect(states(result.current)).toEqual(['ready', 'ready', 'ready', 'ready']),
    );
    expect(listFacts).not.toHaveBeenCalled();
    expect(listFieldReports).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({
      orgRecordVisible: false,
      orgFacts: null,
      fieldReportsEnabled: false,
      fieldReports: null,
      userId: null,
    });
  });

  it('keeps a failed read apart from the ones that loaded', async () => {
    listBoard.mockResolvedValue(refuse('permission denied'));
    listFacts.mockResolvedValue(refuse('record offline'));
    listFieldReports.mockResolvedValue(refuse('field queue offline'));
    loadRouting.mockRejectedValue(new Error('network'));
    const { result } = renderPage();
    await waitFor(() =>
      expect(states(result.current)).toEqual(['failed', 'failed', 'failed', 'failed']),
    );
    expect(result.current.reads.board.error).toBe('Could not load the board.');
    expect(result.current.reads.routing.error).toBe('Could not reach the server.');
    expect(result.current.reads.orgRecord.error).toBe('record offline');
    expect(result.current.reads.fieldReports.error).toBe('field queue offline');
    expect(result.current).toMatchObject({
      board: null,
      pendingOutbound: null,
      orgFacts: null,
      fieldReports: null,
    });
  });

  it('counts messages waiting to send when outbound approval is on', async () => {
    vi.mocked(isOutboundApprovalEnabled).mockReturnValue(true);
    const { result } = renderPage();
    await waitFor(() => expect(result.current.reads.board.state).toBe('ready'));
    expect(listOutbound).toHaveBeenCalledWith('np-1');
    expect(result.current.pendingOutbound).toBe(1);
    // A failed message read leaves the count unknown, not zero, and the board still loads.
    listOutbound.mockResolvedValue({ data: [], error: new Error('nope') } as never);
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.pendingOutbound).toBeNull());
    await waitFor(() => expect(result.current.reads.board.state).toBe('ready'));
    expect(result.current.board).toEqual(page.board);
    expect(result.current.pendingOutbound).toBeNull();
  });

  it('reads everything again on retry', async () => {
    loadRouting.mockResolvedValueOnce(refuse('first try'));
    const { result } = renderPage();
    await waitFor(() => expect(result.current.reads.routing.state).toBe('failed'));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.reads.routing.state).toBe('ready'));
    expect(result.current.routing).toEqual(page.routing);
    expect(listBoard).toHaveBeenCalledTimes(2);
  });
});

describe('useTeamPageData', () => {
  it('reads a value handed in directly, and throws with no provider above it', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <TeamPageDataValue value={page}>{children}</TeamPageDataValue>
    );
    expect(renderHook(() => useTeamPageData(), { wrapper }).result.current).toBe(page);
    // React reports the throw to the window before rethrowing it; handled, jsdom stays quiet.
    const handled = (event: ErrorEvent) => event.preventDefault();
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    window.addEventListener('error', handled);
    expect(() => renderHook(() => useTeamPageData())).toThrow(/TeamPageDataProvider/);
    window.removeEventListener('error', handled);
    quiet.mockRestore();
  });
});
