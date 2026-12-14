/**
 * What these tests prove: the five surface states DR-006 asks for that this
 * view can reach (loading, empty, error), that the org id is passed through,
 * and that the Phil AI panel hides the tab from a member who does not manage
 * organization settings.
 *
 * What they do NOT prove: that a volunteer cannot read a transcript. The mock
 * below answers whatever it is told to answer; it knows nothing about RLS. The
 * access decision lives in the policy added by
 * `supabase/migrations/20260903154933_phil_turns_org_admin_read.sql` and is
 * proven with `npm run rls:truth -- public.phil_turns` against the live
 * database, never here. Asserting authorization against a mock is the artifact
 * `.claude/rules/security-truth.md` exists to reject.
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ConfirmDialogProvider } from '@components/ui/ConfirmDialog';

const listOrgTranscripts = vi.fn();

vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    fetchPhilQualityReview: vi.fn(async () => true),
    philTranscriptsApi: {
      listOrgTranscripts: (...args: unknown[]) => listOrgTranscripts(...args),
    },
  };
});

vi.mock('@api/domains/orgFeatureFlags', () => ({
  listOrgFeatureFlags: vi.fn(async () => ({ data: [], error: null })),
}));

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
    permission: vi.fn(),
    partial: vi.fn(),
  }),
}));

vi.mock('@features/verification', () => ({
  TextPhilCard: () => <div data-testid="text-phil-card">Verify phone</div>,
}));

vi.mock('@features/phil', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@features/phil')>()),
  PhilSettingsAgentAccess: ({ nonprofitId }: { nonprofitId: string }) => (
    <div data-testid="phil-agent-access">MCP for {nonprofitId}</div>
  ),
}));

import PhilTranscriptViewer from './PhilTranscriptViewer';
import PhilAISettings from './PhilAISettings';

const TURN = {
  id: 'turn-1',
  createdAt: '2026-09-03T10:00:00.000Z',
  question: 'How much did we raise last quarter?',
  answer: 'Your recorded donations for Q2 total $12,400.',
  skill: 'finance',
  model: 'claude-sonnet',
  status: 'ok',
  channel: 'web',
};

describe('PhilTranscriptViewer', () => {
  beforeEach(() => {
    listOrgTranscripts.mockReset();
  });
  afterEach(cleanup);

  it('shows a loading state before the read resolves', () => {
    listOrgTranscripts.mockReturnValue(new Promise(() => {}));
    render(<PhilTranscriptViewer nonprofitId="org-1" onBack={() => {}} />);
    expect(screen.getByLabelText('Loading Phil history')).toBeTruthy();
  });

  it('asks for this workspace only, and renders the turn it gets back', async () => {
    listOrgTranscripts.mockResolvedValue({ data: [TURN], error: null });
    render(<PhilTranscriptViewer nonprofitId="org-1" onBack={() => {}} />);
    await waitFor(() => expect(screen.getByText(TURN.question)).toBeTruthy());
    expect(screen.getByText(TURN.answer)).toBeTruthy();
    expect(screen.getByText('finance')).toBeTruthy();
    expect(screen.getByText('claude-sonnet')).toBeTruthy();
    expect(listOrgTranscripts).toHaveBeenCalledWith(
      expect.objectContaining({ nonprofitId: 'org-1' }),
    );
  });

  it('says the read succeeded and returned nothing, not that Phil was never used', async () => {
    listOrgTranscripts.mockResolvedValue({ data: [], error: null });
    render(<PhilTranscriptViewer nonprofitId="org-1" onBack={() => {}} />);
    await waitFor(() => expect(screen.getByText('No Phil history to show')).toBeTruthy());
    expect(screen.getByText(/read succeeded and returned nothing/i)).toBeTruthy();
  });

  it('renders a failed read as an error, never as an empty state', async () => {
    listOrgTranscripts.mockResolvedValue({ data: null, error: new Error('permission denied') });
    render(<PhilTranscriptViewer nonprofitId="org-1" onBack={() => {}} />);
    await waitFor(() => expect(screen.getByText('permission denied')).toBeTruthy());
    expect(screen.queryByText('No Phil history to show')).toBeNull();
  });

  it('does not read at all when no workspace is selected', async () => {
    render(<PhilTranscriptViewer onBack={() => {}} />);
    await waitFor(() => expect(screen.getByText('No Phil history to show')).toBeTruthy());
    expect(listOrgTranscripts).not.toHaveBeenCalled();
  });
});

describe('PhilAISettings transcript history gate', () => {
  beforeEach(() => {
    listOrgTranscripts.mockReset();
    listOrgTranscripts.mockResolvedValue({ data: [], error: null });
  });
  afterEach(cleanup);

  it('offers Phil History to a member who manages organization settings and drills into the viewer', async () => {
    render(
      <ConfirmDialogProvider>
        <PhilAISettings nonprofit={{ id: 'org-1' }} canManageOrganizationSettings />
      </ConfirmDialogProvider>,
    );
    expect(screen.getByText('Phil History')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open Phil History' }));
    await waitFor(() =>
      expect(listOrgTranscripts).toHaveBeenCalledWith(
        expect.objectContaining({ nonprofitId: 'org-1' }),
      ),
    );
  });

  it('hides it from a member who does not', () => {
    render(
      <ConfirmDialogProvider>
        <PhilAISettings nonprofit={{ id: 'org-1' }} canManageOrganizationSettings={false} />
      </ConfirmDialogProvider>,
    );
    expect(screen.queryByText('Phil History')).toBeNull();
    expect(screen.getByText('Text Phil from your phone')).toBeTruthy();
  });
});
