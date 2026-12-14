import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SidePortalLiveDraftView } from './SidePortalLiveDraftView';
import type { SidePortalLiveDraftPayload } from './sidePortalTypes';

const streamChatMock = vi.hoisted(() => vi.fn());
const executeActionMock = vi.hoisted(() => vi.fn());
const executeWorkItemMock = vi.hoisted(() => vi.fn());
const markDonationThankedMock = vi.hoisted(() => vi.fn());
const checkGoogleConnectionMock = vi.hoisted(() => vi.fn());
const getGoogleAuthUrlMock = vi.hoisted(() => vi.fn());
const workspaceRoleState = vi.hoisted(() => ({ isAdminOrFounder: true }));

vi.mock('@api/domains/intelligence/philChatNdjsonStream', () => ({
  fetchPhilChatNdjsonStream: streamChatMock,
}));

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
    checkGoogleConnection: checkGoogleConnectionMock,
    getGoogleAuthUrl: getGoogleAuthUrlMock,
  },
  checkGoogleConnection: checkGoogleConnectionMock,
  getGoogleAuthUrl: getGoogleAuthUrlMock,
}));

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ isAdminOrFounder: workspaceRoleState.isAdminOrFounder }),
}));

function makeStewardshipDraft(
  overrides: Partial<SidePortalLiveDraftPayload> = {},
): SidePortalLiveDraftPayload {
  return {
    id: 'draft-elena-1',
    kind: 'stewardship_note',
    title: 'Thank-You Note: Elena Morales',
    donorName: 'Elena Morales',
    donorEmail: 'elena@moralesfamily.org',
    donorId: 'donor-1',
    donationId: 'gift-101',
    stewardshipKind: 'thank_you',
    subject: 'Thank you for your generous gift',
    fallbackBody:
      'Dear Elena, thank you for your recorded $2,500 gift on Nov 12 supporting Harbor Youth.',
    prompt: 'Draft a warm thank-you note to Elena Morales grounded in her Nov 12 $2,500 gift.',
    citations: ['Gift #101 ($2,500 on 2026-11-12)'],
    autoStream: true,
    ...overrides,
  };
}

describe('SidePortalLiveDraftView', () => {
  beforeEach(() => {
    workspaceRoleState.isAdminOrFounder = true;
    checkGoogleConnectionMock.mockResolvedValue({
      connected: true,
      google_email: 'director@harbortrust.org',
    });
    getGoogleAuthUrlMock.mockResolvedValue('https://accounts.google.com/o/oauth2/auth?state=np-1');
    executeActionMock.mockResolvedValue({
      success: true,
      data: { id: 'wi-steward-1' },
      message: 'Drafted stewardship note.',
    });
    executeWorkItemMock.mockResolvedValue({
      success: true,
      data: { sent: true },
      message:
        'Stewardship note sent to **elena@moralesfamily.org** and the gift was marked thanked.',
    });
    markDonationThankedMock.mockResolvedValue({ data: { id: 'gift-101' }, error: null });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('streams progress steps and live deltas from Phil and finalizes verified body and citations', async () => {
    let resolveStream: ((val: Record<string, unknown>) => void) | null = null;
    streamChatMock.mockImplementationOnce(
      (
        _params: unknown,
        opts: {
          onProgressFrame?: (f: { type: string; payload: Record<string, unknown> }) => void;
          onModelDelta?: (d: string) => void;
        },
      ) =>
        new Promise<Record<string, unknown>>((resolve) => {
          opts.onProgressFrame?.({
            type: 'step_v1',
            payload: { label: 'Reading verified donor gift ledger...' },
          });
          opts.onModelDelta?.('Dear Elena, ');
          opts.onModelDelta?.('your $2,500 gift is already at work.');
          resolveStream = resolve;
        }),
    );

    const onUpdateDraft = vi.fn();
    render(
      <SidePortalLiveDraftView
        draft={makeStewardshipDraft()}
        nonprofitId="np-1"
        user={{ id: 'u-1', name: 'Dishant' }}
        onUpdateDraft={onUpdateDraft}
      />,
    );

    expect(screen.getByTestId('side-portal-stream-status').textContent).toContain(
      'Phil is writing...',
    );
    expect((screen.getByLabelText('Body') as HTMLTextAreaElement).value).toBe(
      'Dear Elena, your $2,500 gift is already at work.',
    );

    await act(async () => {
      resolveStream?.({
        status: 'completed',
        message: {
          text: 'Dear Elena, your verified $2,500 gift on Nov 12 directly funds Harbor Youth.',
          citations: [{ label: 'Harbor Youth Program Ledger' }],
        },
      });
    });

    await waitFor(() => {
      expect(screen.queryByTestId('side-portal-stream-status')).toBeNull();
    });
    expect((screen.getByLabelText('Body') as HTMLTextAreaElement).value).toBe(
      'Dear Elena, your verified $2,500 gift on Nov 12 directly funds Harbor Youth.',
    );
    expect(screen.getByTestId('side-portal-citations-strip').textContent).toContain(
      'Harbor Youth Program Ledger',
    );
    expect(onUpdateDraft).toHaveBeenCalledWith(
      'draft-elena-1',
      expect.objectContaining({
        initialBody: 'Dear Elena, your verified $2,500 gift on Nov 12 directly funds Harbor Youth.',
      }),
    );
  });

  it('populates grounded fallbackBody cleanly when Phil stream fails or abstains', async () => {
    streamChatMock.mockRejectedValueOnce(new Error('Stream unreachable'));
    const onUpdateDraft = vi.fn();
    const draft = makeStewardshipDraft();

    render(
      <SidePortalLiveDraftView
        draft={draft}
        nonprofitId="np-1"
        user={{ id: 'u-1', name: 'Dishant' }}
        onUpdateDraft={onUpdateDraft}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('side-portal-fallback-status')).toHaveTextContent(
        'Grounded draft prepared from recorded gift history',
      );
    });
    expect((screen.getByLabelText('Body') as HTMLTextAreaElement).value).toBe(draft.fallbackBody);
  });

  it('supports in-window editing of To, Subject, and Body plus Gmail compose and Admin Approve & Send', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    const onUpdateDraft = vi.fn();
    const draft = makeStewardshipDraft({
      autoStream: false,
      initialBody: 'Dear Elena, thank you for standing with Harbor Youth.',
    });

    render(
      <SidePortalLiveDraftView
        draft={draft}
        nonprofitId="np-1"
        user={{ id: 'u-admin', name: 'Dishant' }}
        onUpdateDraft={onUpdateDraft}
      />,
    );

    expect(streamChatMock).not.toHaveBeenCalled();

    await waitFor(() => {
      expect(screen.getByTestId('side-portal-send-gmail')).toHaveTextContent(
        'Send via Gmail (director@harbortrust.org)',
      );
    });

    fireEvent.change(screen.getByLabelText('To'), {
      target: { value: 'elena.updated@moralesfamily.org' },
    });
    fireEvent.change(screen.getByLabelText('Subject'), {
      target: { value: 'With gratitude from Pacific Harbor' },
    });
    fireEvent.change(screen.getByLabelText('Body'), {
      target: { value: 'Dear Elena, thank you so much for your $2,500 gift.' },
    });

    expect(onUpdateDraft).toHaveBeenCalledWith('draft-elena-1', {
      donorEmail: 'elena.updated@moralesfamily.org',
    });
    expect(onUpdateDraft).toHaveBeenCalledWith('draft-elena-1', {
      subject: 'With gratitude from Pacific Harbor',
    });

    // Click Send via Gmail
    fireEvent.click(screen.getByTestId('side-portal-send-gmail'));
    expect(openSpy).toHaveBeenCalledWith(
      expect.stringContaining(
        'https://mail.google.com/mail/?view=cm&fs=1&tf=1&authuser=director%40harbortrust.org&to=elena.updated%40moralesfamily.org',
      ),
      '_blank',
      'noopener,noreferrer',
    );

    // Mark gift thanked directly after Gmail compose
    fireEvent.click(screen.getByTestId('side-portal-mark-thanked'));
    await waitFor(() => {
      expect(markDonationThankedMock).toHaveBeenCalledWith('gift-101', 'Dishant');
    });

    // Governed Admin Approve & Send Email executes both execute and executeWorkItem
    fireEvent.click(screen.getByTestId('side-portal-approve-send'));
    await waitFor(() => {
      expect(executeActionMock).toHaveBeenCalledWith(
        'stewardship-send',
        {
          to: 'elena.updated@moralesfamily.org',
          subject: 'With gratitude from Pacific Harbor',
          body: 'Dear Elena, thank you so much for your $2,500 gift.',
          donationId: 'gift-101',
        },
        'np-1',
        expect.objectContaining({ userId: 'u-admin', assistantKey: 'stewardship' }),
      );
      expect(executeWorkItemMock).toHaveBeenCalledWith(
        'wi-steward-1',
        expect.objectContaining({ userId: 'u-admin' }),
      );
    });
    expect(screen.getByTestId('side-portal-live-draft-receipt').textContent).toContain(
      'Stewardship note sent',
    );
  });

  it('queues for leadership approval for non-admin staff and offers Connect Google Email when unlinked', async () => {
    workspaceRoleState.isAdminOrFounder = false;
    checkGoogleConnectionMock.mockResolvedValueOnce({ connected: false });
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    render(
      <SidePortalLiveDraftView
        draft={makeStewardshipDraft({
          autoStream: false,
          initialBody: 'Dear Elena, thank you for your gift.',
        })}
        nonprofitId="np-1"
        user={{ id: 'u-staff', name: 'Maya' }}
        onUpdateDraft={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('side-portal-connect-google')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('side-portal-connect-google'));
    await waitFor(() => {
      expect(getGoogleAuthUrlMock).toHaveBeenCalledWith('np-1');
      expect(openSpy).toHaveBeenCalledWith(
        'https://accounts.google.com/o/oauth2/auth?state=np-1',
        'google-auth',
        'popup=yes,width=520,height=640',
      );
    });

    fireEvent.click(screen.getByTestId('side-portal-queue-send'));
    await waitFor(() => {
      expect(executeActionMock).toHaveBeenCalledTimes(1);
    });
    expect(executeWorkItemMock).not.toHaveBeenCalled();
    expect(screen.getByTestId('side-portal-live-draft-receipt')).toHaveTextContent(
      'Queued for leadership approval',
    );
  });

  it('converts a donor_brief into a pre-addressed personal stewardship note on 1 click', async () => {
    const onUpdateDraft = vi.fn();
    render(
      <SidePortalLiveDraftView
        draft={{
          id: 'brief-marcus-1',
          kind: 'donor_brief',
          title: 'Pre-Call Brief: Marcus Chen',
          donorName: 'Marcus Chen',
          donorEmail: 'marcus@chenfoundation.org',
          subject: 'Pre-Call Brief: Marcus Chen',
          initialBody: 'Key facts: 3 gifts totaling $15,000 since 2024.',
          fallbackBody: 'Key facts: 3 gifts totaling $15,000 since 2024.',
          prompt: 'Prepare a pre-call brief for Marcus Chen.',
          citations: ['Donor Ledger: Marcus Chen ($15,000 lifetime)'],
          autoStream: false,
        }}
        nonprofitId="np-1"
        user={{ id: 'u-1', name: 'Dishant' }}
        onUpdateDraft={onUpdateDraft}
      />,
    );

    expect(screen.getByLabelText('Pre-Call Brief')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('side-portal-turn-into-note'));

    await waitFor(() => {
      expect(screen.getByTestId('side-portal-send-gmail')).toBeInTheDocument();
    });
    expect((screen.getByLabelText('To') as HTMLInputElement).value).toBe(
      'marcus@chenfoundation.org',
    );
    expect((screen.getByLabelText('Subject') as HTMLInputElement).value).toBe(
      'Thank you, Marcus Chen',
    );
    expect(onUpdateDraft).toHaveBeenCalledWith(
      'brief-marcus-1',
      expect.objectContaining({
        kind: 'stewardship_note',
        donorEmail: 'marcus@chenfoundation.org',
      }),
    );
  });

  it('queues a segment_mailer with verified recipients via mailer-send', async () => {
    render(
      <SidePortalLiveDraftView
        draft={{
          id: 'mailer-lapsed-1',
          kind: 'segment_mailer',
          title: 'Spring Renewal Outreach',
          audienceLabel: 'Recurring Donors',
          recipients: [
            { name: 'Elena Morales', email: 'elena@moralesfamily.org', donorId: 'd-1' },
            { name: 'Marcus Chen', email: 'marcus@chenfoundation.org', donorId: 'd-2' },
          ],
          subject: 'Spring Renewal Update',
          initialBody: 'Thank you for sustaining our community programs.',
          fallbackBody: 'Thank you for sustaining our community programs.',
          prompt: 'Draft a spring renewal note for recurring donors.',
          citations: ['Recurring Donor Segment (2 recipients)'],
          autoStream: false,
        }}
        nonprofitId="np-1"
        user={{ id: 'u-1', name: 'Dishant' }}
        onUpdateDraft={vi.fn()}
      />,
    );

    expect(screen.getByText('Recipients (2)')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('side-portal-queue-mailer'));

    await waitFor(() => {
      expect(executeActionMock).toHaveBeenCalledWith(
        'mailer-send',
        expect.objectContaining({
          audienceLabel: 'Recurring Donors',
          subject: 'Spring Renewal Update',
          messages: expect.arrayContaining([
            expect.objectContaining({ to: 'elena@moralesfamily.org' }),
            expect.objectContaining({ to: 'marcus@chenfoundation.org' }),
          ]),
        }),
        'np-1',
        expect.objectContaining({ assistantKey: 'mailer' }),
      );
    });
  });

  it('tracks FNV-1a citation seal edits, re-seals with Phil on 1 click, renders custom cross-domain labels, and pins as live card', async () => {
    streamChatMock.mockResolvedValueOnce({
      status: 'completed',
      message: {
        text: 'Operating reserve verified at $142,800 across 3 restricted funds.',
        citations: [{ label: 'Operating Ledger #402' }],
      },
    });
    const onUpdateDraft = vi.fn();

    render(
      <SidePortalLiveDraftView
        draft={{
          id: 'fin-memo-1',
          kind: 'donor_brief',
          title: 'Q3 Cash Position Memo',
          subject: 'Q3 Cash Position',
          initialBody: 'Operating reserve stands at $142,800.',
          fallbackBody: 'Operating reserve stands at $142,800.',
          prompt: 'Draft Q3 cash memo.',
          citations: ['Operating Ledger #402'],
          autoStream: false,
          domainLabel: 'Finances',
          accentHex: '#15803d',
          eyebrowLabel: 'Finances Memo',
          bodyLabel: 'Treasurer Memo',
          artifactKind: 'board-memo',
        }}
        nonprofitId="np-1"
        user={{ id: 'u-1', name: 'Dishant' }}
        onUpdateDraft={onUpdateDraft}
      />,
    );

    expect(screen.getByText(/Finances Memo · Live Phil Stage/i)).toBeInTheDocument();
    expect(screen.getByTestId('side-portal-citation-seal')).toHaveTextContent(
      'Citations verified (v1)',
    );

    // Edit figure after citation -> breaks seal
    fireEvent.change(screen.getByLabelText('Treasurer Memo'), {
      target: { value: 'Operating reserve stands at $999,000.' },
    });
    expect(screen.getByTestId('side-portal-citation-seal')).toHaveTextContent(
      'Edited after citation - re-verify figures',
    );

    // 1-click Re-seal with Phil restores verified seal
    fireEvent.click(screen.getByTestId('side-portal-reseal-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('side-portal-citation-seal')).toHaveTextContent(
        'Citations verified (v1)',
      );
    });

    // Save checkpoint increments version to v2
    fireEvent.click(screen.getByTestId('side-portal-save-checkpoint'));
    expect(screen.getByTestId('side-portal-citation-seal')).toHaveTextContent(
      'Citations verified (v2)',
    );
  });
});
