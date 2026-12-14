// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { flags, listWorkItems, ws } = vi.hoisted(() => ({
  flags: { preview: false },
  listWorkItems: vi.fn(),
  ws: { nonprofitId: 'np-1' as string | undefined },
}));

vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: (key: string) => key === 'phil.workspace_preview' && flags.preview,
}));
vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ nonprofitId: ws.nonprofitId, isAdminOrFounder: false }),
}));
vi.mock('@contexts/AuthContext', () => ({
  useAuthSession: () => ({ user: { id: 'u-1' } }),
}));
vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  intelligenceApi: { listWorkItems },
}));

import { PhilCardRenderer } from '../PhilCardRenderer';
import { WorkspacePreviewGate } from './WorkspacePreviewGate';
import { pantryCard } from './workspacePreviewFixture';

beforeEach(() => {
  flags.preview = false;
  ws.nonprofitId = 'np-1';
  listWorkItems.mockReset().mockResolvedValue({ data: [], error: null });
});

describe('WorkspacePreviewGate', () => {
  it('renders the fallback with the flag off', () => {
    render(<WorkspacePreviewGate card={pantryCard()} allowApply fallback={<p>generic card</p>} />);
    expect(screen.getByText('generic card')).toBeTruthy();
    expect(screen.queryByTestId('workspace-preview')).toBeNull();
  });

  it('renders the fallback for an unreadable preview or no organization, even with the flag on', () => {
    flags.preview = true;
    const { unmount } = render(
      <WorkspacePreviewGate
        card={pantryCard({ actions: [] })}
        allowApply
        fallback={<p>generic card</p>}
      />,
    );
    expect(screen.getByText('generic card')).toBeTruthy();
    unmount();
    ws.nonprofitId = undefined;
    render(<WorkspacePreviewGate card={pantryCard()} allowApply fallback={<p>generic card</p>} />);
    expect(screen.getByText('generic card')).toBeTruthy();
  });

  it('renders the preview card with the flag on', async () => {
    flags.preview = true;
    render(<WorkspacePreviewGate card={pantryCard()} allowApply fallback={<p>generic card</p>} />);
    await waitFor(() => expect(screen.getByTestId('workspace-preview')).toBeTruthy());
    expect(screen.queryByText('generic card')).toBeNull();
  });
});

describe('PhilCardRenderer card lane 4', () => {
  it('with the flag off, a workspace_preview card renders exactly the generic card', () => {
    const card = pantryCard();
    const { container: viaGate } = render(<PhilCardRenderer card={card} />);
    const generic = viaGate.querySelector('[data-testid="phil-card"]');
    expect(generic?.getAttribute('data-card-kind')).toBe('workspace_preview');
    expect(screen.getByTestId('phil-card-apply').textContent).toBe('Approve');
    expect(screen.queryByTestId('workspace-preview')).toBeNull();
  });

  it('with the flag on, it renders the preview instead of the generic card', async () => {
    flags.preview = true;
    render(<PhilCardRenderer card={pantryCard()} />);
    await waitFor(() => expect(screen.getByTestId('workspace-preview')).toBeTruthy());
    expect(screen.queryByTestId('phil-card')).toBeNull();
  });

  it('leaves every other card kind on the generic path', () => {
    flags.preview = true;
    render(<PhilCardRenderer card={pantryCard({ kind: 'form' })} />);
    expect(screen.getByTestId('phil-card').getAttribute('data-card-kind')).toBe('form');
  });
});
