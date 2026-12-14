import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PHIL_NOTIFY_PREFS_DEFAULTS, type PhilNotice } from '@api';
import type { PhilInboxState } from './usePhilInbox';
import type { PhilNotifyPrefsState } from './usePhilNotifyPrefs';

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ userRole: 'admin', expandedStencilV8Enabled: true }),
}));

import { PhilInboxPanel } from './PhilInboxPanel';

const NOW = () => new Date('2026-10-19T12:00:00Z');

const notice = (over: Partial<PhilNotice> = {}): PhilNotice => ({
  id: 'n1',
  sourceKind: 'task_run',
  title: 'Gifts matched to the books',
  body: 'Three gifts from Friday are matched and waiting for your approval.',
  urgency: 'action',
  linkPath: '/dashboard?task=t-1',
  readAt: null,
  createdAt: '2026-10-19T11:55:00Z',
  sms: { status: 'sent', at: '2026-10-19T11:56:00Z' },
  email: null,
  ...over,
});

const inbox = (over: Partial<PhilInboxState> = {}): PhilInboxState => ({
  notices: [
    notice(),
    notice({
      id: 'n2',
      title: 'Report ready',
      readAt: '2026-10-19T09:00:00Z',
      urgency: 'info',
      sms: null,
    }),
  ],
  unread: 1,
  loading: false,
  error: false,
  ready: true,
  scope: 'org-1',
  setRead: vi.fn().mockResolvedValue(undefined),
  markAllRead: vi.fn().mockResolvedValue(undefined),
  ...over,
});

const prefs = (over: Partial<PhilNotifyPrefsState> = {}): PhilNotifyPrefsState => ({
  prefs: { ...PHIL_NOTIFY_PREFS_DEFAULTS },
  loading: false,
  loadError: false,
  saving: false,
  saveError: null,
  save: vi.fn().mockResolvedValue(true),
  ...over,
});

describe('PhilInboxPanel', () => {
  it('renders the three inbox cards in WorkspaceCardPage with live brief', async () => {
    render(
      <PhilInboxPanel isOpen onClose={vi.fn()} inbox={inbox()} prefsState={prefs()} now={NOW} />,
    );
    expect(screen.getByTestId('phil-inbox')).toBeInTheDocument();
    expect(await screen.findByTestId('inbox-brief')).toHaveTextContent('1 unread');
    expect(await screen.findByText('Unread notices')).toBeInTheDocument();
    expect(screen.getByText('Needs your decision')).toBeInTheDocument();
    expect(screen.getByText('Delivery and quiet hours')).toBeInTheDocument();
  });

  it('offers Mark all read only while something is unread', () => {
    const state = inbox();
    const { rerender } = render(
      <PhilInboxPanel isOpen onClose={vi.fn()} inbox={state} prefsState={prefs()} now={NOW} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Mark all read' }));
    expect(state.markAllRead).toHaveBeenCalledTimes(1);

    rerender(
      <PhilInboxPanel
        isOpen
        onClose={vi.fn()}
        inbox={inbox({ unread: 0 })}
        prefsState={prefs()}
        now={NOW}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Mark all read' })).toBeNull();
  });

  it('shows empty copy when there are no unread notices', async () => {
    const empty = inbox({ notices: [], unread: 0 });
    render(
      <PhilInboxPanel isOpen onClose={vi.fn()} inbox={empty} prefsState={prefs()} now={NOW} />,
    );
    expect(await screen.findByText('No unread notices right now.')).toBeInTheDocument();
    expect(screen.getByText('Nothing needs your decision right now.')).toBeInTheDocument();
  });
});
