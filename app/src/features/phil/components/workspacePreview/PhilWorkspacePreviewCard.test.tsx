// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { listWorkItems, approve, reject, session } = vi.hoisted(() => ({
  listWorkItems: vi.fn(),
  approve: vi.fn(),
  reject: vi.fn(),
  session: { userId: '', isAdmin: false },
}));

vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  intelligenceApi: { listWorkItems },
}));
vi.mock('@api/domains/workspaceAgency', () => ({
  workspaceAgencyApi: { approve, reject },
}));
vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ nonprofitId: 'np-1', isAdminOrFounder: session.isAdmin }),
}));
vi.mock('@contexts/AuthContext', () => ({
  useAuthSession: () => ({ user: { id: session.userId } }),
}));

import { PhilWorkspacePreviewCard } from './PhilWorkspacePreviewCard';
import { readWorkspacePreview } from './workspacePreviewModel';
import {
  ASKER_ID,
  OTHER_ID,
  PANTRY_CARDS,
  PENDING_ROW,
  pantryCard,
} from './workspacePreviewFixture';

const card = pantryCard();
const model = readOrThrow();

function readOrThrow() {
  const read = readWorkspacePreview(card);
  if (!read) throw new Error('fixture must read');
  return read;
}

const committed = {
  pageId: 'page-1',
  title: 'Pantry',
  workspaceTab: 'programs',
  alreadyExists: false,
  placedCardKeys: ['running-low'],
  viewInstallIds: [],
  cannotShow: [],
};

function renderCard(props: { allowApply?: boolean; onNavigate?: () => void } = {}) {
  return render(<PhilWorkspacePreviewCard card={card} model={model} {...props} />);
}

async function ready() {
  await waitFor(() =>
    expect(screen.queryByText('Finding this preview in your approvals.')).toBeNull(),
  );
}

beforeEach(() => {
  listWorkItems.mockReset().mockResolvedValue({ data: [PENDING_ROW], error: null });
  approve.mockReset();
  reject.mockReset().mockResolvedValue({ ok: true, status: 'rejected', workItemId: 'wi-1' });
  session.userId = ASKER_ID;
  session.isAdmin = false;
});

describe('PhilWorkspacePreviewCard', () => {
  it('shows the whole workspace before it exists', async () => {
    renderCard();
    await ready();
    const preview = screen.getByTestId('workspace-preview');
    expect(preview.textContent).toContain('Food Pantry');
    expect(preview.textContent).toContain('Pantry sign-in sheet (Google Sheets), Programs');
    expect(screen.getByTestId('workspace-preview-audience').textContent).toBe(
      'Everyone on the team',
    );
    expect(preview.textContent).toContain('Run by');
    expect(preview.textContent).toContain('Jordan Reyes');
    expect(preview.textContent).toContain('Import the volunteer sign-up sheet');
    expect(preview.textContent).toContain('Nothing is created or copied until you press Create.');
    expect(preview.textContent).toContain("Can't show yet");
    const create = screen.getByTestId('workspace-preview-create') as HTMLButtonElement;
    expect(create.textContent).toBe('Create Food Pantry workspace');
    expect(create.disabled).toBe(false);
    expect(approve).not.toHaveBeenCalled();
  });

  it('creates with the edited name, cards and audience, then shows what was made', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    approve.mockResolvedValue({ ok: true, status: 'executed', workItemId: 'wi-1', committed });
    renderCard({ onNavigate });
    await ready();
    fireEvent.click(screen.getByTestId('workspace-preview-change'));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Pantry' } });
    fireEvent.click(screen.getByLabelText('Remove Households this week'));
    fireEvent.click(screen.getByLabelText('Move Client satisfaction survey up'));
    await user.click(screen.getByRole('combobox', { name: 'Who can see it' }));
    await user.click(screen.getByRole('option', { name: 'Admins and Jordan Reyes' }));
    fireEvent.click(screen.getByTestId('workspace-preview-create'));
    await waitFor(() => expect(screen.getByTestId('workspace-preview-receipt')).toBeTruthy());
    expect(approve).toHaveBeenCalledWith({
      nonprofitId: 'np-1',
      workItemId: 'wi-1',
      editedDraft: {
        title: 'Pantry',
        cards: [PANTRY_CARDS[1], PANTRY_CARDS[3], PANTRY_CARDS[2]],
        audience: 'coordinators',
      },
      resolutionNote:
        'Created from the chat preview. Changed before creating: name, cards, who sees it.',
    });
    expect(screen.getByTestId('workspace-preview').getAttribute('data-state')).toBe('created');
    fireEvent.click(screen.getByTestId('workspace-preview-open'));
    expect(onNavigate).toHaveBeenCalledWith(
      expect.objectContaining({ actionKind: 'navigate', target: 'programs', risk: 'read_only' }),
      card,
    );
  });

  it('will not create without a name', async () => {
    renderCard();
    await ready();
    fireEvent.click(screen.getByTestId('workspace-preview-change'));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: '  ' } });
    expect((screen.getByTestId('workspace-preview-create') as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(screen.getByText('Give the workspace a name.')).toBeTruthy();
  });

  it('disables Create with the reason for someone who did not ask and is not an admin', async () => {
    session.userId = OTHER_ID;
    renderCard();
    await ready();
    expect((screen.getByTestId('workspace-preview-create') as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(screen.getByTestId('workspace-preview-create-reason').textContent).toBe(
      'Only the person who asked for this workspace, or an admin, can create it.',
    );
  });

  it('enables Create for an admin who did not ask', async () => {
    session.userId = OTHER_ID;
    session.isAdmin = true;
    renderCard();
    await ready();
    expect((screen.getByTestId('workspace-preview-create') as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it("shows the server's refusal in its own words", async () => {
    approve.mockResolvedValue({ ok: false, reason: 'refused', message: 'Flag is off.' });
    renderCard();
    await ready();
    fireEvent.click(screen.getByTestId('workspace-preview-create'));
    await waitFor(() =>
      expect(screen.getByTestId('workspace-preview-status').textContent).toBe('Flag is off.'),
    );
  });

  it('Not now sets it aside and creates nothing', async () => {
    renderCard();
    await ready();
    fireEvent.click(screen.getByTestId('workspace-preview-not-now'));
    await waitFor(() => expect(screen.getByTestId('workspace-preview-dismissed')).toBeTruthy());
    expect(approve).not.toHaveBeenCalled();
    expect(reject).toHaveBeenCalledTimes(1);
  });

  it('says when the preview was already decided and offers no Create', async () => {
    listWorkItems.mockResolvedValue({
      data: [{ ...PENDING_ROW, status: 'executed' }],
      error: null,
    });
    renderCard();
    await waitFor(() =>
      expect(screen.getByTestId('workspace-preview-status').textContent).toMatch(/already created/),
    );
    expect((screen.getByTestId('workspace-preview-create') as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect((screen.getByTestId('workspace-preview-change') as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('keeps a read-only thread from creating', async () => {
    renderCard({ allowApply: false });
    await ready();
    expect((screen.getByTestId('workspace-preview-create') as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(screen.getByTestId('workspace-preview-create-reason').textContent).toMatch(/read only/);
  });
});
