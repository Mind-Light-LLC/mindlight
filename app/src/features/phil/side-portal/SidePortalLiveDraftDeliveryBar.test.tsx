import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SidePortalLiveDraftDeliveryBar } from './SidePortalLiveDraftDeliveryBar';
import type { SidePortalLiveDraftPayload } from './sidePortalTypes';

const executeActionMock = vi.hoisted(() => vi.fn());
const executeWorkItemMock = vi.hoisted(() => vi.fn());
const markThankedMock = vi.hoisted(() => vi.fn());
const checkGoogleMock = vi.hoisted(() => vi.fn());
const getGoogleUrlMock = vi.hoisted(() => vi.fn());
const roleState = vi.hoisted(() => ({ isAdminOrFounder: true }));

vi.mock('@api', () => ({
  assistantActions: {
    execute: executeActionMock,
    executeWorkItem: executeWorkItemMock,
  },
  financialsApi: {
    markDonationThanked: markThankedMock,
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
  id: 'deliv-1',
  kind: 'stewardship_note',
  title: 'Thank-You Note: Elena',
  donorName: 'Elena Morales',
  donorEmail: 'elena@moralesfamily.org',
  donationId: 'gift-42',
  subject: 'Thank you',
  fallbackBody: 'Thank you for your gift.',
  prompt: 'Draft note.',
  citations: ['Gift #42'],
  autoStream: false,
};

describe('SidePortalLiveDraftDeliveryBar', () => {
  beforeEach(() => {
    roleState.isAdminOrFounder = true;
    checkGoogleMock.mockResolvedValue({ connected: true, google_email: 'team@harbortrust.org' });
    getGoogleUrlMock.mockResolvedValue('https://accounts.google.com/o/oauth2/auth');
    executeActionMock.mockResolvedValue({
      success: true,
      data: { id: 'wi-1' },
      message: 'Queued.',
    });
    executeWorkItemMock.mockResolvedValue({
      success: true,
      data: { sent: true },
      message: 'Delivered to elena@moralesfamily.org.',
    });
    markThankedMock.mockResolvedValue({ data: { id: 'gift-42' }, error: null });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('renders connected Google email badge, mailto link, Gmail compose, and Admin Approve & Send', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    render(
      <SidePortalLiveDraftDeliveryBar
        nonprofitId="np-1"
        draft={sampleDraft}
        effectiveKind="stewardship_note"
        to="elena@moralesfamily.org"
        subject="Thank you"
        body="Dear Elena, thank you."
        isStreaming={false}
        user={{ id: 'u-1', name: 'Dishant' }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('side-portal-send-gmail')).toHaveTextContent(
        'Send via Gmail (team@harbortrust.org)',
      );
    });

    expect(screen.getByTestId('side-portal-open-mailto')).toHaveAttribute(
      'href',
      expect.stringContaining('mailto:elena%40moralesfamily.org'),
    );

    fireEvent.click(screen.getByTestId('side-portal-send-gmail'));
    expect(openSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('side-portal-approve-send'));
    await waitFor(() => {
      expect(executeWorkItemMock).toHaveBeenCalledWith('wi-1', expect.any(Object));
      expect(screen.getByTestId('side-portal-live-draft-receipt')).toHaveTextContent(
        'Delivered to elena@moralesfamily.org.',
      );
    });
  });
});
