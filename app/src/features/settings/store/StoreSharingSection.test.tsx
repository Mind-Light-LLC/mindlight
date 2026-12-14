import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FIXTURE_EMPTY,
  FIXTURE_EXPECTED_COPY,
  FIXTURE_LOADED,
  FIXTURE_NEEDS_DATA_SELECTED_ID,
  FIXTURE_NEVER_LIST_ON,
  FIXTURE_ORG_NAME,
  createFixtureStoreSharingPort,
} from './storeSharing.fixtures';
import type { StoreSharingPort } from './storeSharingTypes';

const setDashboardTabMock = vi.fn();
const toastMock = { info: vi.fn(), success: vi.fn(), error: vi.fn() };
const confirmMock = vi.fn(async () => true);

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ setDashboardTab: setDashboardTabMock }),
}));
vi.mock('@components/ui/Toast', () => ({
  useToast: () => toastMock,
}));
vi.mock('@components/ui/ConfirmDialog', () => ({
  useConfirmDialog: () => confirmMock,
}));

import { StoreSharingSection } from './StoreSharingSection';

describe('StoreSharingSection', () => {
  beforeEach(() => {
    setDashboardTabMock.mockReset();
    toastMock.info.mockReset();
    toastMock.success.mockReset();
    toastMock.error.mockReset();
    confirmMock.mockReset();
    confirmMock.mockResolvedValue(true);
  });

  afterEach(cleanup);

  it('renders not-connected with the default unavailable port', async () => {
    render(<StoreSharingSection nonprofitId="org-1" orgName={FIXTURE_ORG_NAME} canManage />);
    expect(await screen.findByText(/Workspace Store/i, { selector: 'h2' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText(/the Workspace Store/i)).toBeInTheDocument();
    });
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('renders loading state while port promise is pending', () => {
    const pendingPort: StoreSharingPort = {
      ...createFixtureStoreSharingPort(FIXTURE_LOADED),
      load: () => new Promise(() => undefined),
    };
    render(
      <StoreSharingSection
        nonprofitId="org-1"
        orgName={FIXTURE_ORG_NAME}
        canManage
        port={pendingPort}
      />,
    );
    expect(screen.getByLabelText('Loading Workspace Store')).toBeInTheDocument();
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('renders loaded state, toggles switches, selects rows, and swaps the publish review panel', async () => {
    const basePort = createFixtureStoreSharingPort(FIXTURE_LOADED);
    const saveSpy = vi.fn(basePort.saveSettings);
    const port: StoreSharingPort = { ...basePort, saveSettings: saveSpy };

    render(
      <StoreSharingSection
        nonprofitId="org-1"
        orgName={FIXTURE_ORG_NAME}
        canManage
        port={port}
        initialSelectedId="ws-landlord-outreach"
      />,
    );

    const switch1 = await screen.findByRole('switch', {
      name: 'Let staff start from shared workspaces',
    });
    const switch2 = screen.getByRole('switch', {
      name: 'We work with sensitive clients: never list our workspaces publicly',
    });
    expect(switch1).toHaveAttribute('aria-checked', 'true');
    expect(switch2).toHaveAttribute('aria-checked', 'false');

    expect(screen.getByText(FIXTURE_EXPECTED_COPY.groupTitle)).toBeInTheDocument();
    expect(screen.getByText(FIXTURE_EXPECTED_COPY.groupDescription)).toBeInTheDocument();
    expect(screen.getByText(FIXTURE_EXPECTED_COPY.listedMeta)).toBeInTheDocument();
    expect(screen.getByText(FIXTURE_EXPECTED_COPY.inReviewMeta)).toBeInTheDocument();
    expect(screen.getByText(FIXTURE_EXPECTED_COPY.draftMeta)).toBeInTheDocument();

    expect(
      screen.getByRole('region', { name: 'Landlord Outreach publish review' }),
    ).toBeInTheDocument();

    fireEvent.click(switch1);
    await waitFor(() =>
      expect(saveSpy).toHaveBeenCalledWith('org-1', { staffMayStartFromStore: false }),
    );

    const showingBtn = screen.getByRole('button', {
      name: 'Showing review for Landlord Outreach',
    });
    expect(showingBtn).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(showingBtn);
    expect(screen.queryByRole('region', { name: /publish review/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Continue Move-in Supplies' }));
    expect(
      screen.getByRole('region', { name: 'Move-in Supplies publish review' }),
    ).toBeInTheDocument();
  });

  it('renders empty state when nothing is shared yet', async () => {
    const port = createFixtureStoreSharingPort(FIXTURE_EMPTY);
    render(
      <StoreSharingSection nonprofitId="org-1" orgName={FIXTURE_ORG_NAME} canManage port={port} />,
    );
    expect(await screen.findByText('Nothing shared yet')).toBeInTheDocument();
  });

  it('renders needs-data blockers and navigates to the base dashboard tab on Open workspace', async () => {
    const port = createFixtureStoreSharingPort(FIXTURE_LOADED);
    render(
      <StoreSharingSection
        nonprofitId="org-1"
        orgName={FIXTURE_ORG_NAME}
        canManage
        port={port}
        initialSelectedId={FIXTURE_NEEDS_DATA_SELECTED_ID}
      />,
    );
    expect(await screen.findByText('Fix 2 things first.')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Open workspace' })[0]);
    expect(setDashboardTabMock).toHaveBeenCalledWith('programs');
  });

  it('disables Share when private mode (neverListPublicly) is on', async () => {
    const port = createFixtureStoreSharingPort(FIXTURE_NEVER_LIST_ON);
    render(
      <StoreSharingSection nonprofitId="org-1" orgName={FIXTURE_ORG_NAME} canManage port={port} />,
    );
    const shareBtn = await screen.findByRole('button', { name: 'Share a workspace' });
    expect(shareBtn).toHaveAttribute('aria-disabled', 'true');
    expect(
      screen.getByText('Turn off "never list publicly" to share a workspace.'),
    ).toBeInTheDocument();
  });

  it('renders error state with retry that reloads', async () => {
    const basePort = createFixtureStoreSharingPort(FIXTURE_LOADED);
    const loadSpy = vi
      .fn<StoreSharingPort['load']>()
      .mockResolvedValueOnce({ data: null, error: new Error('boom') })
      .mockImplementationOnce(() => basePort.load('org-1'));
    const port: StoreSharingPort = { ...basePort, load: loadSpy };

    render(
      <StoreSharingSection nonprofitId="org-1" orgName={FIXTURE_ORG_NAME} canManage port={port} />,
    );

    expect(await screen.findByText('The Workspace Store could not load')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(FIXTURE_EXPECTED_COPY.groupTitle)).toBeInTheDocument();
    expect(loadSpy).toHaveBeenCalledTimes(2);
  });

  it('disables controls when canManage is false', async () => {
    const port = createFixtureStoreSharingPort(FIXTURE_LOADED);
    render(
      <StoreSharingSection
        nonprofitId="org-1"
        orgName={FIXTURE_ORG_NAME}
        canManage={false}
        port={port}
      />,
    );
    const switch1 = await screen.findByRole('switch', {
      name: 'Let staff start from shared workspaces',
    });
    expect(switch1).toBeDisabled();
  });
});
