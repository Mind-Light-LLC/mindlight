import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useSearchParams } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { createLocalCardLayoutStore, placementKey } from '@features/widgets';
import type { CardLayoutStore, LayoutSeed } from '@features/widgets';
import { CRM_UNIVERSAL_CARDS } from './cards/crmUniversal';
import { GIVING_CARDS } from './cards/giving';
import { OUTREACH_CARDS } from './cards/outreach';
import { PEOPLE_CARDS } from './cards/people';
import { TODAY_CARDS } from './cards/today';
import { CLOSE_DONOR_CARD_POPUP_EVENT } from '../donor-attention/donorSidePortalBridge';
import { DonorsCardPage, SEEDS, useOpenCard } from './DonorsCardPage';
import { DONORS_CARD_REGISTRY } from './registry';

// What the group lists hold now, so a card cell lands without editing this file.
const LISTED = [
  ...TODAY_CARDS,
  ...GIVING_CARDS,
  ...OUTREACH_CARDS,
  ...PEOPLE_CARDS,
  ...CRM_UNIVERSAL_CARDS,
];
const keyOf = (seed: LayoutSeed) => (typeof seed === 'string' ? seed : seed.key);
/** The titles the page draws by default for a person who sees every card, in seed order. */
const seededTitles = () =>
  SEEDS.map(keyOf).flatMap((key) => {
    const card = DONORS_CARD_REGISTRY.catalog.get(key);
    return card ? [card.title] : [];
  });

const hooks = vi.hoisted(() => ({
  donorList: vi.fn(),
  approvals: vi.fn(),
  activity: vi.fn(),
  pledges: vi.fn(),
  role: { value: 'founder' as string | null },
}));
vi.mock('../hooks/useDonorList', () => ({ useDonorList: hooks.donorList }));
vi.mock('../donor-outreach-log/useOutreachApprovals', () => ({
  useOutreachApprovals: hooks.approvals,
}));
vi.mock('../donor-outreach-log/useOutreachActivity', () => ({
  useOutreachActivity: hooks.activity,
}));
vi.mock('@hooks/usePledges', () => ({ usePledges: hooks.pledges }));
vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ userRole: hooks.role.value, expandedStencilV8Enabled: true }),
}));
vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({ user: { id: 'u-1' }, nonprofit: { id: 'np-1' } }),
}));
vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-1' } }),
}));
vi.mock('../donor-households/useDonorHouseholds', () => ({
  useDonorHouseholds: () => ({ households: [], loading: false, error: null }),
}));
vi.mock('../donor-segment-builder/useDonorSegments', () => ({
  useDonorSegments: () => ({ savedSegments: [], deleteSegment: vi.fn() }),
}));
vi.mock('../donor-segment-builder/useFiscalYearStartMonth', () => ({
  useFiscalYearStartMonth: () => 1,
}));
vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@api')>()),
  listCrmOrganizations: vi.fn().mockResolvedValue({ data: [], error: null }),
  listCrmAffiliations: vi.fn().mockResolvedValue({ data: [], error: null }),
  listCrmPledgesWithInstallments: vi.fn().mockResolvedValue({ data: [], error: null }),
  listCrmMergeAudit: vi.fn().mockResolvedValue({ data: [], error: null }),
  listDonorSegments: vi.fn().mockResolvedValue({ data: [], error: null }),
}));

const NOW = new Date('2026-11-09T12:00:00Z');
const ROWS = [
  { id: 'g1', donor_name: 'Ada', amount: 100, received_date: '2026-11-05' },
  { id: 'g2', donor_name: 'Cy', amount: 500, received_date: '2025-12-01' },
];
const DONORS = [
  {
    id: 'ada',
    name: 'Ada',
    giftCount: 1,
    totalGiven: 100,
    lastGift: '2026-11-05',
    donationIds: ['g1'],
  },
  {
    id: 'cy',
    name: 'Cy',
    giftCount: 1,
    totalGiven: 500,
    lastGift: '2025-12-01',
    donationIds: ['g2'],
  },
].map((d) => ({
  ...d,
  firstGift: d.lastGift,
  sources: ['mindlight'],
  affinity: { riskLevel: 'safe' },
}));

let store: CardLayoutStore;
const onImportGiving = vi.fn();
const onRefresh = vi.fn();

function Probe() {
  const [params] = useSearchParams();
  return <output data-testid="url">{params.toString()}</output>;
}

async function renderPage(url = '/') {
  const view = render(
    <MemoryRouter initialEntries={[url]}>
      <Probe />
      <DonorsCardPage
        nonprofitId="np-1"
        orgName="Lantern"
        donations={ROWS}
        onImportGiving={onImportGiving}
        onRefresh={onRefresh}
        store={store}
        now={NOW}
      />
    </MemoryRouter>,
  );
  // The card page is a lazy entry, then the store answers; both settle before the grid draws.
  await screen.findByRole('heading', { level: 1, name: 'Donors' });
  await act(() => Promise.resolve());
  return view;
}

/** The cards on the grid, by their title headings; a face may list names under its own list. */
const cells = () =>
  screen
    .queryAllByRole('heading', { level: 2 })
    .map((heading) => heading.closest<HTMLElement>('[role="listitem"]'))
    .filter((cell): cell is HTMLElement => cell !== null);
const titles = () => cells().map((cell) => within(cell).getByRole('heading').textContent);
/** One card on the grid by its title, wherever the cards that land beside it put it. */
const cellTitled = (title: string): HTMLElement => {
  const at = titles().indexOf(title);
  if (at < 0) throw new Error(`No card titled "${title}" on the grid.`);
  return cells()[at];
};
const url = () => screen.getByTestId('url').textContent;

beforeEach(() => {
  hooks.role.value = 'founder';
  hooks.donorList.mockReset().mockReturnValue({
    donors: DONORS,
    loading: false,
    error: null,
    contactsTruncated: false,
  });
  hooks.approvals.mockReturnValue({ items: [], loading: false, error: null });
  hooks.activity.mockReturnValue({ items: [], loading: false, error: null });
  hooks.pledges.mockReturnValue({ pledges: [], loading: false, error: '' });
  onImportGiving.mockReset();
  onRefresh.mockReset();
  resetOverlayRuntime();
  window.localStorage.clear();
  store = createLocalCardLayoutStore();
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => 1000);
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('PointerEvent', MouseEvent);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('DonorsCardPage', () => {
  it('seeds the page from pages.md and registers every card its group lists name', () => {
    expect(SEEDS.join(' ')).toBe(
      'today giving directory retention lapsed outreach gift-sizes thanks commitments',
    );
    expect(DONORS_CARD_REGISTRY.page).toBe('donors');
    const keys = [...DONORS_CARD_REGISTRY.modules.keys()];
    expect(keys).toEqual(LISTED.map((module) => placementKey(module.card, 'donors')));
    expect(keys).toEqual(expect.arrayContaining(['today', 'directory', 'lapsed']));
  });

  it('draws the v8 header, Phil brief, and every seeded card in page order', async () => {
    await renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Donors' })).toBeInTheDocument();
    expect(screen.getByText('Relationships, giving history, and stewardship.')).toBeInTheDocument();
    expect(screen.getByText('Gifts updated recently')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('donors-import-csv-btn'));
    expect(onImportGiving).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('donors-phil-sentence')).toHaveTextContent(
      '1 person is worth a note today, with $100 raised in 2026 and 1 gift to thank.',
    );

    expect(titles()).toEqual(seededTitles());
    expect(titles()).toEqual(expect.arrayContaining(['Today', 'Not back this year']));
    const today = cellTitled('Today');
    const lapsed = cellTitled('Not back this year');
    expect(within(today).getByText('person worth a note today')).toBeInTheDocument();
    expect(within(today).getByText('Thank')).toBeInTheDocument();
    expect(within(today).getByText('Ada')).toBeInTheDocument();
    expect(within(lapsed).getByText('$500 given by them to date')).toBeInTheDocument();
    expect(within(lapsed).getByText('Gave in 2025, not yet in 2026')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('prompts to import CSV or connect Zeffy and Bloomerang in the brief when no donors exist', async () => {
    hooks.donorList.mockReturnValue({
      donors: [],
      loading: false,
      error: null,
      contactsTruncated: false,
    });
    render(
      <MemoryRouter initialEntries={['/']}>
        <DonorsCardPage
          nonprofitId="np-1"
          orgName="Lantern"
          donations={[]}
          onImportGiving={onImportGiving}
          onRefresh={onRefresh}
          store={store}
          now={NOW}
        />
      </MemoryRouter>,
    );
    await screen.findByRole('list', { name: 'Donors cards' });
    expect(screen.getByTestId('donors-phil-sentence')).toHaveTextContent(
      'Import giving history by CSV or connect Zeffy and Bloomerang, and Phil maps relationships and thank-you notes.',
    );
  });

  it('shows no donor card to a person whose tier may not see donor names', async () => {
    hooks.role.value = 'volunteer';
    await renderPage();
    expect(cells()).toEqual([]);
    expect(screen.queryByTestId('donors-quick-directory-btn')).toBeNull();
    expect(screen.queryByTestId('donors-quick-segments-btn')).toBeNull();
  });

  it('reaches Donor Directory and Segments in one click from header quick actions', async () => {
    await renderPage();
    fireEvent.click(screen.getByTestId('donors-quick-directory-btn'));
    expect(url()).toBe('card=directory');
    const dirCard = screen.getByTestId('expanded-stencil-card');
    expect(dirCard).toHaveAccessibleName('Directory, expanded');
    expect(await within(dirCard).findByText('Donor directory')).toBeInTheDocument();

    fireEvent.click(within(dirCard).getByRole('button', { name: 'Collapse Directory' }));
    expect(url()).toBe('');

    fireEvent.click(screen.getByTestId('donors-quick-segments-btn'));
    expect(url()).toBe('card=segments');
    const segCard = screen.getByTestId('expanded-stencil-card');
    expect(segCard).toHaveAccessibleName('Segments, expanded');
    expect(await within(segCard).findByText('Standard cohorts')).toBeInTheDocument();
  });

  it('opens the card an address names, and closing it answers the address', async () => {
    await renderPage('/?tab=donors:today&card=lapsed');
    const card = screen.getByTestId('expanded-stencil-card');
    expect(card).toHaveAccessibleName('Not back this year, expanded');
    expect(within(card).getByText('Prior-year total (2025)')).toBeInTheDocument();
    fireEvent.click(within(card).getByRole('button', { name: 'Collapse Not back this year' }));
    // The address no longer names a card, so a reload stays closed.
    expect(url()).toBe('tab=donors%3Atoday');
  });

  it('opens Today from its card and prints its expanded action queue', async () => {
    await renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Open Today' }));
    expect(url()).toBe('card=today');
    const card = screen.getByTestId('expanded-stencil-card');
    expect(within(card).getByText('1 person')).toBeInTheDocument();
    expect(within(card).getByText('Ada')).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new CustomEvent(CLOSE_DONOR_CARD_POPUP_EVENT));
    });
    expect(url()).toBe('');
    await waitFor(() => {
      expect(screen.queryByTestId('expanded-stencil-card')).toBeNull();
    });
  });

  it('seeds Directory on the default grid and opens all donors in one click', async () => {
    await renderPage();
    const directory = cellTitled('Directory');
    expect(within(directory).getByText('people in your directory')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open Directory' }));
    expect(url()).toBe('card=directory');
    const card = screen.getByTestId('expanded-stencil-card');
    expect(card).toHaveAccessibleName('Directory, expanded');
    expect(await within(card).findByText('Donor directory')).toBeInTheDocument();
  });

  it('offers Try again on a failed donor read, which re-reads the rows and the list', async () => {
    hooks.donorList.mockReturnValue({
      donors: [],
      loading: false,
      error: 'timeout',
      contactsTruncated: false,
    });
    await renderPage();
    const reads = hooks.donorList.mock.calls.length;
    expect(within(cellTitled('Directory')).getByRole('alert')).toBeInTheDocument();
    fireEvent.click(
      within(within(cellTitled('Today')).getByRole('alert')).getByRole('button', {
        name: 'Try again',
      }),
    );
    await act(() => Promise.resolve());
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(hooks.donorList.mock.calls.length).toBeGreaterThan(reads);
  });

  it.each([
    ['institutional-accounts', 'Institutional accounts', '0 accounts'],
    ['pledge-schedules', 'Pledge schedules', 'Fulfillment progress'],
    ['duplicate-queue', 'Duplicate review', '0 to review'],
  ])(
    'registers and opens the universal CRM card %s on the Donors grid',
    async (cardKey, title, expectedText) => {
      await renderPage(`/?tab=donors:today&card=${cardKey}`);
      const card = screen.getByTestId('expanded-stencil-card');
      expect(card).toHaveAccessibleName(`${title}, expanded`);
      expect(await within(card).findByText(expectedText)).toBeInTheDocument();
    },
  );
});

describe('useOpenCard', () => {
  const at = (url: string) => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MemoryRouter initialEntries={[url]}>
        <Probe />
        {children}
      </MemoryRouter>
    );
    return renderHook(() => useOpenCard(), { wrapper });
  };

  it('maps old Donors addresses onto cards, keeping Waiting apart from Drafts', () => {
    expect(at('/?tab=donors:activity').result.current).toMatchObject({
      open: 'outreach',
      outreachState: 'waiting',
    });
    expect(at('/?tab=donors:mailers').result.current).toMatchObject({
      open: 'outreach',
      outreachState: 'drafts',
    });
    expect(at('/?dtab=segments').result.current.open).toBe('segments');
    expect(at('/?tab=donors:reports').result.current.open).toBe('giving');
    expect(at('/?tab=donors:today').result.current.open).toBeNull();
    expect(at('/?tab=team:directory').result.current.open).toBeNull();
    expect(at('/?tab=donors:activity&card=lapsed').result.current.open).toBe('lapsed');
  });

  it('writes the open card, retires the old parameter and sends the tab home', () => {
    const { result } = at('/?dtab=segments&tab=donors:mailers');
    act(() => result.current.setOpen('today'));
    expect(url()).toBe('tab=donors%3Atoday&card=today');
    expect(result.current).toMatchObject({ open: 'today', outreachState: undefined });
    act(() => result.current.setOpen(null));
    expect(url()).toBe('tab=donors%3Atoday');
    expect(result.current.open).toBeNull();
  });
});
