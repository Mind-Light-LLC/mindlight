import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { KnowledgeHub } from '@features/knowledge-hub';
import { i18n } from '@/i18n';
import { UNITED_STATES_FACTS } from '@lib/jurisdictionFacts';
import { TodayView } from './TodayView';

const programs = vi.fn();
const grants = vi.fn();
const memories = vi.fn();
const documentRead = vi.fn();
const team = vi.fn();
const activity = vi.fn();
const exportBundle = vi.fn();

vi.mock('@api', () => ({
  getNonprofitById: async (id: string) => ({ name: `Organization ${id}` }),
  missionLedger: {
    getMission: async () => ({ data: null, error: null }),
    listPillars: async () => ({ data: [], error: null }),
    listAspirations: async () => ({ data: [], error: null }),
  },
  queryPrograms: (...args: unknown[]) => programs(...args),
  queryWorkspaceGrants: (...args: unknown[]) => grants(...args),
  queryDonationsSummary: async () => ({ data: null, error: null }),
  teamApi: { list: (...args: unknown[]) => team(...args) },
  intelligenceApi: {
    listMemoryEntries: (...args: unknown[]) => memories(...args),
    getMemoryDocument: (...args: unknown[]) => documentRead(...args),
    getPhilMemoryQuotaStatus: async () => ({ data: null, error: null }),
  },
  orgActivityApi: { listOrgActivity: (...args: unknown[]) => activity(...args) },
  memoryExportApi: { exportMemoryBundle: (...args: unknown[]) => exportBundle(...args) },
  assistantActions: {},
}));
vi.mock('@api/client', () => ({
  default: { supabase: { auth: { getUser: async () => ({ data: { user: { id: 'viewer' } } }) } } },
}));
vi.mock('@hooks/useMlScene', () => ({ useMlScene: () => 'morning' }));
vi.mock('@contexts/ThemeContext', () => ({ useTheme: () => ({ themeMode: 'light' }) }));
vi.mock('@features/phil', () => ({ PhilIslandDock: () => null }));
vi.mock('@features/files', () => ({ FilesPanel: () => null }));
vi.mock('@features/agent-tasks', () => ({ TasksSurface: () => null }));
vi.mock('./TodayFactsRow', () => ({ TodayFactsRow: () => null }));
vi.mock('./TrailTeammateTasks', () => ({ TrailTeammateTasks: () => null }));

function HomeHarness({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Memory Your organization
      </button>
      <KnowledgeHub
        isOpen={open}
        onClose={() => setOpen(false)}
        nonprofitId={id}
        setActiveTab={vi.fn()}
      />
    </>
  );
}

function home(id = 'one') {
  return <HomeHarness id={id} />;
}

async function openMemory() {
  fireEvent.click(screen.getByRole('button', { name: /^Memory Your organization/ }));
  return screen.findByRole('dialog', { name: 'Organizational Knowledge' });
}

beforeEach(async () => {
  vi.resetAllMocks();
  await i18n.changeLanguage('en');
  programs.mockResolvedValue({ data: [], error: null });
  grants.mockResolvedValue({
    data: [{ id: 'grant-1', title: 'Community grant', funderName: null, status: 'draft' }],
    error: null,
  });
  memories.mockResolvedValue({ data: [], error: null });
  documentRead.mockResolvedValue({ data: null, error: null });
  team.mockResolvedValue({ data: [{ profile_id: 'viewer', role: 'owner' }], error: null });
  activity.mockResolvedValue({ data: { rows: [], nextCursor: null }, error: null });
});

describe('Home Memory interaction', () => {
  it('opens the real dialog with an incomplete grant, reaches history, and reopens', async () => {
    render(home());
    expect(memories).not.toHaveBeenCalled();
    const dialog = await openMemory();
    await waitFor(() =>
      expect(within(dialog).getByRole('button', { name: /Community grant/ })).toBeVisible(),
    );
    fireEvent.click(within(dialog).getByRole('tab', { name: /Audit log/ }));
    expect(await within(dialog).findByText('No activity on record yet.')).toBeVisible();
    expect(activity).toHaveBeenCalledWith(expect.objectContaining({ nonprofitId: 'one' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await openMemory();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Community grant/ })).toBeVisible(),
    );
  });

  it('shows a record error and retries instead of claiming nothing is recorded', async () => {
    programs.mockResolvedValueOnce({ data: null, error: new Error('Unavailable') });
    render(home());
    await openMemory();
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load programs.');
    expect(screen.queryByText('Nothing recorded yet.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: 'Community grant' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps a failed About read out of the editor until retry succeeds', async () => {
    documentRead.mockResolvedValueOnce({ data: null, error: new Error('Unavailable') });
    render(home());
    await openMemory();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load the About description.',
    );
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    documentRead.mockResolvedValue({
      data: { content: 'Our reviewed organization overview.' },
      error: null,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Our reviewed organization overview.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
  });

  it('retries a rejected history read without a false empty-history message', async () => {
    activity.mockRejectedValueOnce(new Error('Offline'));
    render(home());
    const dialog = await openMemory();
    fireEvent.click(within(dialog).getByRole('tab', { name: /Audit log/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the activity feed.');
    expect(screen.queryByText('No activity on record yet.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No activity on record yet.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('resets the organization, About editor and management controls on a workspace switch', async () => {
    documentRead.mockResolvedValue({
      data: { content: 'First organization overview.' },
      error: null,
    });
    const view = render(home());
    await openMemory();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    expect(screen.getByRole('button', { name: /Save/ })).toBeInTheDocument();
    documentRead.mockResolvedValue({
      data: { content: 'Second organization overview.' },
      error: null,
    });
    team.mockResolvedValue({ data: [{ profile_id: 'viewer', role: 'staff' }], error: null });
    view.rerender(home('two'));
    expect(screen.queryByText('First organization overview.')).toBeNull();
    expect(await screen.findByText('Second organization overview.')).toBeInTheDocument();
    expect(screen.getByText('Organization two')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save|^Edit$/ })).toBeNull();
  });

  it('surfaces membership and export failures instead of silently disabling the workspace', async () => {
    team.mockRejectedValueOnce(new Error('Offline'));
    render(home());
    await openMemory();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load your workspace membership.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByRole('button', { name: 'Community grant' });
    exportBundle.mockRejectedValue(new Error('Offline'));
    fireEvent.click(screen.getByRole('button', { name: 'Download everything' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not export your memory.');
  });

  it('settles an export when host membership arrives for the same open organization', async () => {
    let settleExport: (value: unknown) => void = () => {};
    exportBundle.mockReturnValue(
      new Promise((resolve) => {
        settleExport = resolve;
      }),
    );
    const props = { isOpen: true, nonprofitId: 'one', onClose: vi.fn() };
    const view = render(<KnowledgeHub {...props} />);
    await screen.findByRole('button', { name: 'Community grant' });
    fireEvent.click(screen.getByRole('button', { name: 'Download everything' }));
    expect(screen.getByRole('button', { name: 'Preparing.' })).toBeDisabled();
    view.rerender(<KnowledgeHub {...props} team={[{ profile_id: 'viewer', role: 'owner' }]} />);
    await act(async () => {
      settleExport({ data: null, error: new Error('Offline') });
    });
    expect(screen.getByRole('button', { name: 'Download everything' })).toBeEnabled();
    expect(screen.getByRole('alert')).toHaveTextContent('Could not export your memory.');
  });
});
