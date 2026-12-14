import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Suspense } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';

const api = vi.hoisted(() => ({
  getNonprofitById: vi.fn(),
  queryPrograms: vi.fn(),
  intelligenceApi: {
    listMemoryEntries: vi.fn().mockResolvedValue({ data: [], error: null }),
    updateMemoryEntry: vi.fn().mockResolvedValue({ data: null, error: null }),
    forgetMemoryEntry: vi.fn().mockResolvedValue({ data: null, error: null }),
    logAction: vi.fn().mockResolvedValue({ data: null, error: null }),
  },
  capabilityRoutesApi: {
    load: vi.fn().mockResolvedValue({ data: null, error: null }),
  },
  queryWorkspaceGrants: vi.fn().mockResolvedValue({ data: [], error: null }),
  missionLedger: {
    listAspirations: vi.fn().mockResolvedValue({ data: [], error: null }),
  },
}));
const hub = vi.hoisted(() => ({
  team: [] as Array<Record<string, unknown>>,
  identityLoading: false,
  identityError: null as string | null,
  reloadIdentity: vi.fn(),
  exporting: false,
  exportError: null as string | null,
  handleExportBundle: vi.fn(),
}));

vi.mock('@api', () => api);
vi.mock('../useKnowledgeHubController', () => ({
  useKnowledgeHubController: () => hub,
  formatRoutingRules: () => [],
}));
vi.mock('../DocumentsTab', () => ({
  useSafeFilesLibrary: () => ({ grouped: null, loading: false, error: null, refresh: vi.fn() }),
  flattenGroupedLibrary: () => [],
  safeFormatLibraryDate: () => null,
  matchesDocumentWorkspace: () => true,
}));
vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ nonprofitId: 'np-1', userRole: 'admin', isAdminOrFounder: true }),
}));
vi.mock('@contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u-1' } }) }));
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));
const philMocks = vi.hoisted(() => ({
  openSidePortal: vi.fn(),
}));
vi.mock('@hooks/useMlScene', () => ({ useMlScene: () => 'morning' }));
vi.mock('@features/phil', () => ({
  workspaceAccentVars: () => ({}),
  openSidePortal: philMocks.openSidePortal,
}));

import MemoryCardPage, { MEMORY_CARD_MODULES } from './MemoryCardPage';
import type { MemoryOrgRow } from './memoryFaces';

const LAST_YEAR = new Date().getUTCFullYear() - 1;
const ORG: MemoryOrgRow = {
  name: 'Harbor Civic Arts',
  mission_statement: 'Creative equity and paid career pathways for Harbor youth.',
  ein: '990202611',
  founded_year: 2014,
  mailing_address: '420 W 6th St, San Pedro',
  category: 'Arts, Culture and Youth Development',
  annual_revenue: 2162000,
  annual_expenses: 2089000,
  people_served_annually: 1420,
  fiscal_year: LAST_YEAR,
  tax_form_990_url: 'https://example.org/990.pdf',
  updated_at: new Date().toISOString(),
};
const PROGRAMS = [
  { name: 'Harbor Stage', status: 'active', updatedAt: '2026-11-02T00:00:00Z' },
  { name: 'Portside Lab', status: null, updatedAt: '2026-10-01T00:00:00Z' },
  { name: 'Summer Murals', status: 'completed', updatedAt: null },
];
const TEAM = [
  { full_name: 'Rosa Tran', role: 'board_member' },
  { full_name: 'Ana Ruiz', role: 'board_chair' },
  { full_name: 'Sam Lee', role: 'admin' },
  { full_name: 'Kai Ono', role: 'volunteer' },
  { full_name: 'Gone Person', role: 'staff', status: 'removed' },
];

function renderPage(over: { setActiveTab?: (tab: string) => void; onAddFile?: () => void } = {}) {
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const setActiveTab = over.setActiveTab ?? vi.fn();
  const onAddFile = over.onAddFile ?? vi.fn();
  render(
    <QueryClientProvider client={queries}>
      <Suspense fallback={<p>Loading</p>}>
        <MemoryCardPage nonprofitId="np-1" setActiveTab={setActiveTab} onAddFile={onAddFile} />
      </Suspense>
    </QueryClientProvider>,
  );
  return { setActiveTab, onAddFile };
}

const card = (title: string) => {
  const heading = screen.getByRole('heading', { name: title });
  const article = heading.closest('article');
  if (!article) throw new Error(`No card for ${title}`);
  return within(article);
};

describe('MemoryCardPage', () => {
  beforeEach(() => {
    api.getNonprofitById.mockResolvedValue(ORG);
    api.queryPrograms.mockResolvedValue({ data: PROGRAMS, error: null });
    api.intelligenceApi.listMemoryEntries.mockResolvedValue({ data: [], error: null });
    api.capabilityRoutesApi.load.mockResolvedValue({ data: null, error: null });
    api.queryWorkspaceGrants.mockResolvedValue({ data: [], error: null });
    api.missionLedger.listAspirations.mockResolvedValue({ data: [], error: null });
    hub.team = TEAM;
    hub.identityError = null;
    hub.exportError = null;
    hub.handleExportBundle.mockReset();
    philMocks.openSidePortal.mockReset();
  });
  afterEach(() => resetOverlayRuntime());

  it('draws the title, the summary and every card in its fixed order, with no Arrange', async () => {
    const { onAddFile } = renderPage();
    expect(await screen.findByRole('heading', { name: 'Memory' })).toBeInTheDocument();
    expect(screen.getByTestId('memory-card-page')).toHaveAttribute('data-titled-gold-page', 'true');
    expect(
      screen.getByText(
        'What your organization knows, your stored files and connections, and when each fact was true.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Upload' })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByTestId('memory-brief')).toHaveTextContent(
        '4 of 9 parts of your record are filled in.',
      ),
    );
    const titles = screen.getAllByRole('article').map((a) => a.querySelector('h2')?.textContent);
    expect(titles).toEqual(MEMORY_CARD_MODULES.map((m) => m.card.title));
    expect(screen.queryByTestId('grid-arrange')).not.toBeInTheDocument();

    expect(card('Who we are').getByText(ORG.mission_statement as string)).toBeInTheDocument();
    expect(card('Yearly numbers').getByText('$2,162,000')).toBeInTheDocument();
    expect(card('Programs').getByText('2')).toBeInTheDocument();
    expect(card('Programs').getByText('running')).toBeInTheDocument();
    expect(card('Board and team').getByText('2')).toBeInTheDocument();
    expect(card('Board and team').getByText('board')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('memory-add-file'));
    expect(onAddFile).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('memory-download'));
    expect(hub.handleExportBundle).toHaveBeenCalledTimes(1);
  });

  it('opens an expanded stencil with the detail and Edit to where it changes', async () => {
    const { setActiveTab } = renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Open Yearly numbers' }));
    const surface = within(await screen.findByTestId('expanded-stencil-card'));
    expect(surface.getByText(`Fiscal year ${LAST_YEAR}`)).toBeInTheDocument();
    expect(surface.getByText('$2,089,000')).toBeInTheDocument();
    fireEvent.click(surface.getByRole('button', { name: 'Edit profile' }));
    expect(setActiveTab).toHaveBeenCalledWith('settings:org-profile');
  });

  it('says a card could not load when its source fails, and handles empty profile state', async () => {
    api.queryPrograms.mockResolvedValue({ data: null, error: new Error('down') });
    api.getNonprofitById.mockResolvedValue({ name: 'New org' });
    const { setActiveTab } = renderPage();
    expect(await screen.findByText('Programs could not load. Nothing was changed.')).toBeVisible();
    expect(card('Board and team').getByText('2')).toBeInTheDocument();
    expect(card('Board and team').getByText('board')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByTestId('memory-brief')).toHaveTextContent(
        'Part of it could not load right now.',
      ),
    );
    expect(card('Who we are').getByText('Who you are is not on record')).toBeInTheDocument();
    expect(card('Who we are').queryByRole('button', { name: 'Add them' })).toBeNull();
    fireEvent.click(card('Who we are').getByRole('button', { name: 'Open Who we are' }));
    const surface = within(await screen.findByTestId('expanded-stencil-card'));
    fireEvent.click(surface.getByRole('button', { name: 'Edit profile' }));
    expect(setActiveTab).toHaveBeenCalledWith('settings:org-profile');
  });
});
