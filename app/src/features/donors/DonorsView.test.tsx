import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import React from 'react';
import DonorsView from './DonorsView';

const workspaceNonprofit = vi.hoisted(() => ({
  id: 'np-1' as string | undefined,
  name: 'Test Org',
}));
const workspaceFlags = vi.hoisted(() => ({
  showPremiumModuleExplainer: false,
}));

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({
    nonprofit: workspaceNonprofit.id
      ? { id: workspaceNonprofit.id, name: workspaceNonprofit.name }
      : null,
    donations: [{ id: 'g1', amount: 100 }],
    refresh: vi.fn(),
  }),
}));

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({
    showPremiumModuleExplainer: workspaceFlags.showPremiumModuleExplainer,
    expandedStencilV8Enabled: true,
  }),
}));

vi.mock('./grid/DonorsCardPage', () => ({
  DonorsCardPage: ({
    nonprofitId,
    orgName,
    donations,
    onImportGiving,
  }: {
    nonprofitId: string;
    orgName?: string;
    donations: unknown[];
    onImportGiving: () => void;
  }) => (
    <div data-testid="donors-card-page">
      <span>
        {nonprofitId}:{orgName}:{donations.length}
      </span>
      <button type="button" onClick={onImportGiving}>
        Open Importer
      </button>
    </div>
  ),
}));

vi.mock('@features/overview', () => ({
  DonorImporter: ({ isOpen }: { isOpen: boolean }) =>
    isOpen ? <div data-testid="donor-importer" /> : null,
}));

vi.mock('@components/ui/ModuleAccessPrompt', () => ({
  default: ({ module }: { module: string }) => <div data-testid="access-prompt">{module}</div>,
}));

describe('DonorsView', () => {
  it('cuts over directly to DonorsCardPage on primary mount and opens the importer', async () => {
    workspaceNonprofit.id = 'np-1';
    workspaceFlags.showPremiumModuleExplainer = false;
    render(
      <MemoryRouter>
        <DonorsView />
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('donors-card-page')).toHaveTextContent('np-1:Test Org:1');
    expect(screen.queryByTestId('donor-importer')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open Importer' }));
    expect(screen.getByTestId('donor-importer')).toBeInTheDocument();
  });

  it('forwards explicit donations prop on embedded mounts', async () => {
    workspaceNonprofit.id = 'np-1';
    workspaceFlags.showPremiumModuleExplainer = false;
    render(
      <MemoryRouter>
        <DonorsView donations={[{ id: 'd1' }, { id: 'd2' }]} />
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('donors-card-page')).toHaveTextContent('np-1:Test Org:2');
  });

  it('shows a loading status while nonprofit identity is unresolved', () => {
    workspaceNonprofit.id = undefined;
    workspaceFlags.showPremiumModuleExplainer = false;
    render(
      <MemoryRouter>
        <DonorsView />
      </MemoryRouter>,
    );
    expect(screen.getByRole('status', { name: 'Loading Donors cards' })).toBeInTheDocument();
    expect(screen.queryByTestId('donors-card-page')).toBeNull();
  });

  it('shows ModuleAccessPrompt when premium explainer is active', () => {
    workspaceNonprofit.id = 'np-1';
    workspaceFlags.showPremiumModuleExplainer = true;
    render(
      <MemoryRouter>
        <DonorsView />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('access-prompt')).toHaveTextContent('Donor Management');
    expect(screen.queryByTestId('donors-card-page')).toBeNull();
  });
});
