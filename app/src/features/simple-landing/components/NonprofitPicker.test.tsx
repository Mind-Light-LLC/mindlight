import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  FederatedNonprofit,
  FederatedSearchOutcome,
  federatedNonprofitSearchWithOutcome,
} from '@lib/nonprofitFederatedSearch';
import { clearNonprofitSearchCache, setCachedSearchOutcome } from '@lib/nonprofitSearchCache';
import { NonprofitPicker, type NonprofitPickerFooterContext } from './NonprofitPicker';

const federatedSearchMock = vi.fn<typeof federatedNonprofitSearchWithOutcome>();
vi.mock('@lib/nonprofitFederatedSearch', () => ({
  federatedNonprofitSearchWithOutcome: (
    ...args: Parameters<typeof federatedNonprofitSearchWithOutcome>
  ) => federatedSearchMock(...args),
  formatEin: (ein: unknown) => String(ein ?? ''),
}));

function outcome(rows: FederatedNonprofit[], allSourcesFailed = false): FederatedSearchOutcome {
  return { rows, allSourcesFailed, failedSourceCount: allSourcesFailed ? 5 : 0 };
}

function row(overrides: Partial<FederatedNonprofit> = {}): FederatedNonprofit {
  return {
    id: 'np_1',
    name: 'Rivertown Youth Collective',
    ein: '47-1820934',
    city: 'Portland',
    state: 'OR',
    address: '',
    zip: '',
    category: 'Youth Development',
    description: '',
    logo_url: null,
    website_url: null,
    owner_id: null,
    source: 'mindlight',
    is_verified: true,
    total_revenue: null,
    ntee_code: null,
    ...overrides,
  };
}

function deferred() {
  let resolve!: (value: FederatedSearchOutcome) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<FederatedSearchOutcome>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

const input = () => screen.getByRole('textbox', { name: 'Search for your nonprofit by name' });
const changeQuery = (value: string) => fireEvent.change(input(), { target: { value } });
const advance = (milliseconds = 90) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds);
  });
const footer = ({ query, resultCount, searchFailed }: NonprofitPickerFooterContext) => (
  <span>{`footer:${query}:${resultCount}:${searchFailed}`}</span>
);

beforeEach(() => {
  vi.useFakeTimers();
  clearNonprofitSearchCache();
  federatedSearchMock.mockReset().mockResolvedValue(outcome([]));
});
afterEach(() => {
  cleanup();
  clearNonprofitSearchCache();
  if (vi.isFakeTimers()) vi.clearAllTimers();
  vi.useRealTimers();
});

describe('NonprofitPicker', () => {
  it('debounces trimmed input at 90ms and returns a keyboard-picked row', async () => {
    const selected = row({ owner_id: 'owner-1' });
    federatedSearchMock.mockResolvedValue(outcome([selected]));
    const onPick = vi.fn();
    render(<NonprofitPicker onPick={onPick} />);
    changeQuery(' rivertown ');
    expect(screen.getByText('Searching…')).toBeInTheDocument();
    await advance(89);
    expect(federatedSearchMock).not.toHaveBeenCalled();
    await advance(1);
    expect(federatedSearchMock).toHaveBeenCalledWith(
      'rivertown',
      expect.any(Function),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    vi.useRealTimers();
    const user = userEvent.setup();
    await user.tab();
    expect(screen.getByRole('button', { name: /Join workspace/ })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onPick).toHaveBeenCalledWith(selected);
  });

  it('renders onPartial rows immediately while federated search is still pending instead of hiding behind Searching', async () => {
    const pendingSearch = deferred();
    federatedSearchMock.mockReturnValue(pendingSearch.promise);

    render(<NonprofitPicker onPick={vi.fn()} renderFooter={footer} />);
    changeQuery('oxfam');
    expect(screen.getByText('Searching…')).toBeInTheDocument();

    await advance(90);
    const onPartial = federatedSearchMock.mock.calls[0]?.[1];
    expect(onPartial).toBeTypeOf('function');

    // Deliver fast-arm partial while full Promise is still pending!
    act(() => {
      onPartial?.([
        row({
          id: 'wikidata_Q191292',
          name: 'Oxfam GB',
          ein: '202918',
          city: 'Oxford',
          state: '',
          country: 'GB',
          source: 'wikidata',
          is_verified: false,
        }),
      ]);
    });

    expect(screen.queryByText('Searching…')).not.toBeInTheDocument();
    expect(screen.getByText('Oxfam GB')).toBeInTheDocument();
    expect(screen.getByText('footer:oxfam:1:false')).toBeInTheDocument();

    // Now settle the full promise with an additional registry match.
    await act(async () => {
      pendingSearch.resolve(
        outcome([
          row({
            id: 'wikidata_Q191292',
            name: 'Oxfam GB',
            ein: '202918',
            city: 'Oxford',
            state: '',
            country: 'GB',
            source: 'wikidata',
            is_verified: false,
          }),
          row({
            id: 'pp_oxfam_us',
            name: 'Oxfam America',
            ein: '23-7069110',
            city: 'Boston',
            state: 'MA',
            country: 'US',
            source: 'propublica',
            is_verified: false,
          }),
        ]),
      );
    });

    expect(screen.getByText('Oxfam GB')).toBeInTheDocument();
    expect(screen.getByText('Oxfam America')).toBeInTheDocument();
    expect(screen.getByText('footer:oxfam:2:false')).toBeInTheDocument();
  });

  it('displays instant 0ms curated and cached matches on input change before the 90ms debounce fires', () => {
    render(<NonprofitPicker onPick={vi.fn()} />);

    // Curated match at 0ms
    changeQuery('Horizon');
    expect(federatedSearchMock).not.toHaveBeenCalled();
    expect(screen.queryByText('Searching…')).not.toBeInTheDocument();
    expect(screen.getByText('Horizon Community Foundation')).toBeInTheDocument();

    // Cached prefix match at 0ms
    setCachedSearchOutcome(
      'narik',
      outcome([
        row({
          id: 'wd_narika',
          name: 'Narika',
          ein: '94-3178920',
          city: 'Fremont',
          state: 'CA',
          country: 'US',
          source: 'wikidata',
        }),
      ]),
    );
    changeQuery('narika');
    expect(federatedSearchMock).not.toHaveBeenCalled();
    expect(screen.queryByText('Searching…')).not.toBeInTheDocument();
    expect(screen.getByText('Narika')).toBeInTheDocument();
  });

  it('aborts superseded in-flight searches via AbortController on rapid keystrokes', async () => {
    const firstPending = deferred();
    const secondPending = deferred();
    federatedSearchMock
      .mockReturnValueOnce(firstPending.promise)
      .mockReturnValueOnce(secondPending.promise);

    render(<NonprofitPicker onPick={vi.fn()} />);
    changeQuery('oxf');
    await advance(90);

    const firstSignal = federatedSearchMock.mock.calls[0]?.[2]?.signal;
    expect(firstSignal).toBeInstanceOf(AbortSignal);
    expect(firstSignal?.aborted).toBe(false);

    // Rapid next keystroke aborts the in-flight request immediately.
    changeQuery('oxfam');
    expect(firstSignal?.aborted).toBe(true);

    await advance(90);
    const secondSignal = federatedSearchMock.mock.calls[1]?.[2]?.signal;
    expect(secondSignal?.aborted).toBe(false);
  });

  it('renders confirmed-empty results and a current footer context', async () => {
    render(<NonprofitPicker onPick={vi.fn()} renderFooter={footer} />);
    changeQuery('  unlisted  ');
    expect(screen.queryByText(/footer:/)).not.toBeInTheDocument();
    await advance();
    expect(screen.getByText('No matches for “unlisted”.')).toBeInTheDocument();
    expect(screen.getByText('footer:unlisted:0:false')).toBeInTheDocument();
  });

  it('does not search below two characters and cancels a queued search', async () => {
    render(<NonprofitPicker onPick={vi.fn()} />);
    changeQuery('a');
    await advance();
    expect(federatedSearchMock).not.toHaveBeenCalled();
    changeQuery('river');
    await advance(45);
    changeQuery('');
    await advance();
    expect(federatedSearchMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId('landing-results')).not.toBeInTheDocument();
    expect(input()).toHaveAttribute('aria-expanded', 'false');
  });

  it.each(['returned', 'rejected'])(
    'recovers from a %s failure through keyboard retry',
    async (failure) => {
      const retry = deferred();
      if (failure === 'returned') federatedSearchMock.mockResolvedValueOnce(outcome([], true));
      else federatedSearchMock.mockRejectedValueOnce(new Error('Connection failed.'));
      federatedSearchMock.mockReturnValueOnce(retry.promise);
      render(<NonprofitPicker onPick={vi.fn()} renderFooter={footer} />);
      changeQuery('rivertown');
      await advance();
      expect(screen.getByTestId('landing-search-error')).toBeInTheDocument();
      expect(screen.queryByText(/No matches/)).not.toBeInTheDocument();
      expect(screen.getByText('footer:rivertown:0:true')).toBeInTheDocument();
      vi.useRealTimers();
      const user = userEvent.setup();
      await user.tab();
      expect(screen.getByRole('button', { name: 'try again' })).toHaveFocus();
      await user.keyboard('{Enter}');
      expect(screen.getByText('Searching…')).toBeInTheDocument();
      await waitFor(() => expect(federatedSearchMock).toHaveBeenCalledTimes(2));
      await act(async () => retry.resolve(outcome([row()])));
      expect(screen.getByText('Rivertown Youth Collective')).toBeInTheDocument();
      expect(screen.queryByTestId('landing-search-error')).not.toBeInTheDocument();
      expect(screen.getByText('footer:rivertown:1:false')).toBeInTheDocument();
      expect(federatedSearchMock).toHaveBeenCalledTimes(2);
    },
  );

  it('seeds the initial query and preserves the six-result cap', async () => {
    const rows = Array.from({ length: 8 }, (_, index) =>
      row({ id: `np-${index}`, name: `Org ${index}` }),
    );
    federatedSearchMock.mockResolvedValue(outcome(rows));
    render(<NonprofitPicker onPick={vi.fn()} initialQuery="river" renderFooter={footer} />);
    expect(input()).toHaveValue('river');
    await advance();
    expect(federatedSearchMock).toHaveBeenCalledWith(
      'river',
      expect.any(Function),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(screen.getAllByTestId('landing-result-card')).toHaveLength(6);
    expect(screen.getByText('footer:river:6:false')).toBeInTheDocument();
  });

  it.each(['matches', 'empty', 'failure', 'rejection'])(
    'ignores obsolete %s during the next debounce',
    async (kind) => {
      const previous = deferred();
      const current = deferred();
      federatedSearchMock
        .mockReturnValueOnce(previous.promise)
        .mockReturnValueOnce(current.promise);
      render(<NonprofitPicker onPick={vi.fn()} renderFooter={footer} />);
      changeQuery('river');
      await advance();
      changeQuery('bridge');
      await advance(45);
      await act(async () => {
        if (kind === 'rejection') previous.reject(new Error('Old request failed.'));
        else previous.resolve(outcome(kind === 'matches' ? [row()] : [], kind === 'failure'));
      });
      expect(screen.getByText('Searching…')).toBeInTheDocument();
      expect(screen.queryByText('Rivertown Youth Collective')).not.toBeInTheDocument();
      expect(screen.queryByText(/footer:|No matches|could not reach/)).not.toBeInTheDocument();
      expect(federatedSearchMock).toHaveBeenCalledTimes(1);
      await advance(45);
      expect(federatedSearchMock).toHaveBeenLastCalledWith(
        'bridge',
        expect.any(Function),
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
      await act(async () =>
        current.resolve(outcome([row({ id: 'bridge', name: 'Bridge Foundation' })])),
      );
      expect(screen.getByText('Bridge Foundation')).toBeInTheDocument();
      expect(screen.getByText('footer:bridge:1:false')).toBeInTheDocument();
    },
  );

  it('invalidates the old request when typing returns to an earlier query', async () => {
    const previous = deferred();
    federatedSearchMock
      .mockReturnValueOnce(previous.promise)
      .mockResolvedValueOnce(outcome([row({ name: 'Fresh River' })]));
    render(<NonprofitPicker onPick={vi.fn()} />);
    changeQuery('river');
    await advance();
    changeQuery('bridge');
    await advance(45);
    changeQuery('river');
    await act(async () => previous.resolve(outcome([row()])));
    expect(screen.getByText('Searching…')).toBeInTheDocument();
    await advance();
    expect(screen.getByText('Fresh River')).toBeInTheDocument();
    expect(federatedSearchMock.mock.calls.map(([query]) => query)).toEqual(['river', 'river']);
  });

  it('ignores obsolete partial and final responses after newer results settle', async () => {
    const previous = deferred();
    federatedSearchMock
      .mockReturnValueOnce(previous.promise)
      .mockResolvedValueOnce(outcome([row({ name: 'Bridge Foundation' })]));
    render(<NonprofitPicker onPick={vi.fn()} />);
    changeQuery('river');
    await advance();
    const onPartial = federatedSearchMock.mock.calls[0][1];
    changeQuery('bridge');
    await advance();
    act(() => onPartial?.([row()]));
    await act(async () => previous.resolve(outcome([], true)));
    expect(screen.getByText('Bridge Foundation')).toBeInTheDocument();
    expect(screen.queryByTestId('landing-search-error')).not.toBeInTheDocument();
  });

  it('keeps a dismissed dropdown closed until focus and preserves the portaled result click', async () => {
    federatedSearchMock.mockResolvedValue(outcome([row()]));
    const onPick = vi.fn();
    render(<NonprofitPicker onPick={onPick} initialQuery="river" />);
    await advance();
    fireEvent.keyDown(input(), { key: 'Escape' });
    expect(screen.queryByTestId('landing-results')).not.toBeInTheDocument();
    fireEvent.focus(input());
    const card = screen.getByRole('button', { name: /Create workspace/ });
    fireEvent.mouseDown(card);
    fireEvent.click(card);
    expect(onPick).toHaveBeenCalledTimes(1);
    fireEvent.mouseDown(document.body);
    expect(screen.queryByTestId('landing-results')).not.toBeInTheDocument();
  });

  it('cancels queued work on unmount', async () => {
    const { unmount } = render(<NonprofitPicker onPick={vi.fn()} initialQuery="river" />);
    unmount();
    await advance();
    expect(federatedSearchMock).not.toHaveBeenCalled();
  });
});
