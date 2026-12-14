import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { DiscoveryFloatingSearch } from './DiscoveryFloatingSearch';
import type { DiscoveryMapFilters } from '../types';
import { isVoiceDictationEnabled } from '@features/voice';
import { i18n } from '@/i18n';

// Control the dictation flag deterministically; keep the real hook + button.
vi.mock('@features/voice', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@features/voice')>();
  return { ...actual, isVoiceDictationEnabled: vi.fn(() => false) };
});
const mockFlag = vi.mocked(isVoiceDictationEnabled);

const filters = (query = ''): DiscoveryMapFilters => ({
  query,
  category: 'all',
  type: 'all',
  orgSize: 'all',
  partnerOnly: false,
  videoOnly: false,
  verifiedOnly: false,
  showNonprofitHq: true,
  showEvents: false,
  showCampaigns: true,
});

class FakeRecognition {
  lang = '';
  interimResults = false;
  continuous = false;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null =
    null;
  onerror: (() => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn();
  static last: FakeRecognition | null = null;
  constructor() {
    FakeRecognition.last = this;
  }
}

const setSpeech = (ctor: unknown) => {
  (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition = ctor;
};

describe('DiscoveryFloatingSearch', () => {
  beforeEach(() => {
    FakeRecognition.last = null;
    setSpeech(FakeRecognition);
    mockFlag.mockReturnValue(false);
  });
  afterEach(async () => {
    setSpeech(undefined);
    await act(async () => {
      await i18n.changeLanguage('en');
    });
  });

  it('renders the single search input', () => {
    render(<DiscoveryFloatingSearch filters={filters()} onUpdateFilter={vi.fn()} />);
    expect(screen.getByPlaceholderText(/what causes concern you/i)).toBeInTheDocument();
  });

  it('shows no mic when the dictation flag is off', () => {
    render(<DiscoveryFloatingSearch filters={filters()} onUpdateFilter={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /search by voice/i })).toBeNull();
  });

  it('appends dictated speech to the existing query when enabled', () => {
    mockFlag.mockReturnValue(true);
    const onUpdateFilter = vi.fn();
    render(<DiscoveryFloatingSearch filters={filters('animal')} onUpdateFilter={onUpdateFilter} />);

    const mic = screen.getByRole('button', { name: /search by voice/i });
    fireEvent.click(mic);
    FakeRecognition.last?.onresult?.({ results: [[{ transcript: 'shelter' }]] });

    expect(onUpdateFilter).toHaveBeenCalledWith('query', 'animal shelter');
  });

  it('renders the externalized placeholder in the active locale', async () => {
    await act(async () => {
      await i18n.changeLanguage('es');
    });
    render(<DiscoveryFloatingSearch filters={filters()} onUpdateFilter={vi.fn()} />);
    expect(screen.getByPlaceholderText(/causas te preocupan/i)).toBeInTheDocument();
  });

  it('keeps the search input present and usable in an RTL locale', async () => {
    await act(async () => {
      await i18n.changeLanguage('ar');
    });
    render(<DiscoveryFloatingSearch filters={filters()} onUpdateFilter={vi.fn()} />);
    expect(screen.getByRole('searchbox')).toBeInTheDocument();
  });

  // The panel is the whole point of the search fix: the canvas only mounts pins
  // inside the current viewport, so before this a query reported a count in the
  // sidebar and showed nothing at all on the globe.
  describe('results panel', () => {
    const results = [
      { id: 'a', name: 'Redondo Food Bank', city: 'Redondo Beach', state: 'CA' },
      { id: 'b', name: 'Seal Beach Shelter', city: 'Seal Beach', state: 'CA' },
    ] as never;

    it('stays hidden while the query is empty', () => {
      render(
        <DiscoveryFloatingSearch filters={filters()} onUpdateFilter={vi.fn()} results={results} />,
      );
      fireEvent.focus(screen.getByRole('searchbox'));
      expect(screen.queryByRole('listbox')).toBeNull();
    });

    it('names every match once a query is typed', () => {
      render(
        <DiscoveryFloatingSearch
          filters={filters('beach')}
          onUpdateFilter={vi.fn()}
          results={results}
        />,
      );
      fireEvent.focus(screen.getByRole('searchbox'));
      expect(screen.getByText('Redondo Food Bank')).toBeInTheDocument();
      expect(screen.getByText('Seal Beach Shelter')).toBeInTheDocument();
    });

    it('says so rather than going blank when a query matches nothing', () => {
      render(
        <DiscoveryFloatingSearch filters={filters('zzzz')} onUpdateFilter={vi.fn()} results={[]} />,
      );
      fireEvent.focus(screen.getByRole('searchbox'));
      expect(screen.getByText(/no organizations match/i)).toBeInTheDocument();
    });

    it('hands the picked organization back to the map', () => {
      const onSelectResult = vi.fn();
      render(
        <DiscoveryFloatingSearch
          filters={filters('beach')}
          onUpdateFilter={vi.fn()}
          results={results}
          onSelectResult={onSelectResult}
        />,
      );
      fireEvent.focus(screen.getByRole('searchbox'));
      fireEvent.click(screen.getByText('Redondo Food Bank'));
      expect(onSelectResult).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
    });

    it('frames the results on Enter for a keyword query, and never calls Phil', () => {
      const onFocusResults = vi.fn();
      const onAskPhil = vi.fn();
      render(
        <DiscoveryFloatingSearch
          filters={filters('food bank')}
          onUpdateFilter={vi.fn()}
          results={results}
          onFocusResults={onFocusResults}
          onAskPhil={onAskPhil}
        />,
      );
      fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Enter' });
      expect(onFocusResults).toHaveBeenCalledTimes(1);
      expect(onAskPhil).not.toHaveBeenCalled();
    });

    it('still routes a question-shaped query to Phil on Enter', () => {
      const onFocusResults = vi.fn();
      const onAskPhil = vi.fn();
      render(
        <DiscoveryFloatingSearch
          filters={filters('who helps kids in Fremont?')}
          onUpdateFilter={vi.fn()}
          results={results}
          onFocusResults={onFocusResults}
          onAskPhil={onAskPhil}
        />,
      );
      fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Enter' });
      expect(onAskPhil).toHaveBeenCalledWith('who helps kids in Fremont?');
      expect(onFocusResults).not.toHaveBeenCalled();
    });

    it('clears the query from the pill', () => {
      const onUpdateFilter = vi.fn();
      render(
        <DiscoveryFloatingSearch filters={filters('beach')} onUpdateFilter={onUpdateFilter} />,
      );
      fireEvent.click(screen.getByRole('button', { name: /clear search/i }));
      expect(onUpdateFilter).toHaveBeenCalledWith('query', '');
    });

    it('renders the add-a-nonprofit slot beside the pill', () => {
      render(
        <DiscoveryFloatingSearch
          filters={filters()}
          onUpdateFilter={vi.fn()}
          addAction={<button type="button">Add a nonprofit</button>}
        />,
      );
      expect(screen.getByRole('button', { name: 'Add a nonprofit' })).toBeInTheDocument();
    });
  });
});
