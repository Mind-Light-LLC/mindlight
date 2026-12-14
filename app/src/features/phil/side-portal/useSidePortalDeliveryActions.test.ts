import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSidePortalDeliveryActions } from './useSidePortalDeliveryActions';
import type { SidePortalLiveDraftPayload } from './sidePortalTypes';

const executeActionMock = vi.hoisted(() => vi.fn());
const executeWorkItemMock = vi.hoisted(() => vi.fn());
const markDonationThankedMock = vi.hoisted(() => vi.fn());
const checkGoogleMock = vi.hoisted(() => vi.fn());
const getGoogleUrlMock = vi.hoisted(() => vi.fn());
const roleState = vi.hoisted(() => ({ isAdminOrFounder: true }));

vi.mock('@api', () => ({
  assistantActions: {
    execute: executeActionMock,
    executeWorkItem: executeWorkItemMock,
  },
  financialsApi: {
    markDonationThanked: markDonationThankedMock,
  },
}));

vi.mock('@api/domains/googleWorkspace', () => ({
  default: {
    checkGoogleConnection: checkGoogleMock,
    getGoogleAuthUrl: getGoogleUrlMock,
  },
  checkGoogleConnection: checkGoogleMock,
  getGoogleAuthUrl: getGoogleUrlMock,
}));

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ isAdminOrFounder: roleState.isAdminOrFounder }),
}));

const sampleDraft: SidePortalLiveDraftPayload = {
  id: 'd-1',
  kind: 'stewardship_note',
  title: 'Thank-You Note',
  donorName: 'Elena Morales',
  donorEmail: 'elena@moralesfamily.org',
  donationId: 'gift-1',
  subject: 'Thank you',
  fallbackBody: 'Thank you for your gift.',
  prompt: 'Draft note.',
  citations: ['Gift #1'],
  autoStream: false,
};

describe('useSidePortalDeliveryActions', () => {
  beforeEach(() => {
    roleState.isAdminOrFounder = true;
    checkGoogleMock.mockResolvedValue({ connected: true, google_email: 'ops@harbortrust.org' });
    getGoogleUrlMock.mockResolvedValue('https://accounts.google.com/o/oauth2/auth');
    executeActionMock.mockResolvedValue({
      success: true,
      data: { id: 'wi-9' },
      message: 'Queued.',
    });
    executeWorkItemMock.mockResolvedValue({
      success: true,
      data: { sent: true },
      message: 'Sent to **elena@moralesfamily.org**.',
    });
    markDonationThankedMock.mockResolvedValue({ data: { id: 'gift-1' }, error: null });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('validates missing email and executes stewardship-send plus executeWorkItem for admins', async () => {
    const { result, rerender } = renderHook(
      ({ to }: { to: string }) =>
        useSidePortalDeliveryActions({
          nonprofitId: 'np-1',
          draft: sampleDraft,
          effectiveKind: 'stewardship_note',
          to,
          subject: 'Thank you',
          body: 'Thank you for your gift.',
          user: { id: 'u-1', name: 'Dishant' },
        }),
      { initialProps: { to: 'not-an-email' } },
    );

    await waitFor(() => {
      expect(result.current.googleConnected).toBe(true);
      expect(result.current.googleEmail).toBe('ops@harbortrust.org');
    });

    await act(async () => {
      await result.current.handleGovernedSend();
    });
    expect(result.current.errorMsg).toContain('valid recipient email');

    rerender({ to: 'elena@moralesfamily.org' });
    await act(async () => {
      await result.current.handleGovernedSend();
    });
    expect(executeActionMock).toHaveBeenCalledWith(
      'stewardship-send',
      expect.objectContaining({ to: 'elena@moralesfamily.org', donationId: 'gift-1' }),
      'np-1',
      expect.objectContaining({ assistantKey: 'stewardship' }),
    );
    expect(executeWorkItemMock).toHaveBeenCalledWith('wi-9', expect.any(Object));
    expect(result.current.receiptMsg).toContain('Sent to elena@moralesfamily.org.');
  });

  it('falls back to communication-draft when segment_mailer has no recipient list yet', async () => {
    const { result } = renderHook(() =>
      useSidePortalDeliveryActions({
        nonprofitId: 'np-1',
        draft: { ...sampleDraft, kind: 'segment_mailer', recipients: [] },
        effectiveKind: 'segment_mailer',
        to: '',
        subject: 'Spring Update',
        body: 'Community update.',
        user: { id: 'u-1', name: 'Dishant' },
      }),
    );

    await act(async () => {
      await result.current.handleGovernedSend();
    });
    expect(executeActionMock).toHaveBeenCalledWith(
      'communication-draft',
      expect.objectContaining({ source: 'side_portal', subject: 'Spring Update' }),
      'np-1',
      expect.any(Object),
    );
  });
});
