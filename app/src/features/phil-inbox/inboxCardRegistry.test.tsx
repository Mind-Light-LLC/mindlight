import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PHIL_NOTIFY_PREFS_DEFAULTS, type PhilNotice } from '@api';
import {
  ExpandedStencilSurface,
  assertZeroBubbleOverflow,
  type CardModule,
  type ExpandedStencilContext,
} from '@features/widgets';
import { InboxCardProvider } from './inboxCardContext';
import {
  APPROVALS_INBOX_CARD,
  DELIVERY_INBOX_CARD,
  INBOX_CARD_MODULES,
  UNREAD_INBOX_CARD,
  inboxCardRegistry,
} from './inboxCardRegistry';
import type { PhilInboxState } from './usePhilInbox';
import type { PhilNotifyPrefsState } from './usePhilNotifyPrefs';

const NOW = () => new Date('2026-10-19T12:00:00Z');

const LONG_TITLE =
  'Quarterly California Community Foundation Restricted Youth Housing Grant Expenditure Tie-Out Ready For Immediate Executive Review';
const LONG_BODY =
  'Reconciled 418 HMIS participant attendance records against $112,500 in restricted payroll and direct food pantry disbursements across three South Los Angeles sites.';

const makeNotice = (over: Partial<PhilNotice> = {}): PhilNotice => ({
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

const makeInbox = (over: Partial<PhilInboxState> = {}): PhilInboxState => ({
  notices: [
    makeNotice(),
    makeNotice({
      id: 'n2',
      sourceKind: 'work_item',
      title: 'Urgent filing due tomorrow',
      body: 'CA RRF-1 renewal packet needs executive sign-off.',
      urgency: 'urgent',
      linkPath: '/dashboard?tab=verification',
    }),
    makeNotice({
      id: 'n3',
      title: 'Report ready',
      body: 'Monthly summary exported.',
      readAt: '2026-10-19T09:00:00Z',
      urgency: 'info',
      linkPath: null,
      sms: null,
    }),
  ],
  unread: 2,
  loading: false,
  error: false,
  ready: true,
  scope: 'org-1',
  setRead: vi.fn().mockResolvedValue(undefined),
  markAllRead: vi.fn().mockResolvedValue(undefined),
  ...over,
});

const makePrefs = (over: Partial<PhilNotifyPrefsState> = {}): PhilNotifyPrefsState => ({
  prefs: { ...PHIL_NOTIFY_PREFS_DEFAULTS },
  loading: false,
  loadError: false,
  saving: false,
  saveError: null,
  save: vi.fn().mockResolvedValue(true),
  ...over,
});

function renderExpandedCard(
  mod: CardModule,
  opts: {
    inbox?: PhilInboxState;
    prefsState?: PhilNotifyPrefsState;
    onOpenNotice?: (notice: PhilNotice) => void;
    visibility?: 'full' | 'summary';
    readOnlyActor?: string | null;
  } = {},
) {
  const inbox = opts.inbox ?? makeInbox();
  const prefsState = opts.prefsState ?? makePrefs();
  const context: ExpandedStencilContext = {
    card: mod.card,
    page: 'home',
    visibility: opts.visibility ?? 'full',
    collapse: vi.fn(),
    open: vi.fn(),
    readOnlyActor: opts.readOnlyActor ?? null,
  };
  if (!mod.expanded) throw new Error(`Card ${mod.card.key} missing expanded stencil`);
  return {
    inbox,
    prefsState,
    ...render(
      <InboxCardProvider value={{ inbox, prefsState, onOpenNotice: opts.onOpenNotice, now: NOW }}>
        <ExpandedStencilSurface
          stencil={mod.expanded}
          context={context}
          title={mod.card.title}
          icon={mod.icon}
          page="home"
          motion="settled"
        />
      </InboxCardProvider>,
    ),
  };
}

describe('inboxCardRegistry', () => {
  it('registers all 3 inbox cards with stencil + expanded and no legacy Popup or Face', () => {
    expect(INBOX_CARD_MODULES.map((m) => m.card.key)).toEqual(['unread', 'approvals', 'delivery']);
    expect(inboxCardRegistry.modules.size).toBe(3);
    for (const mod of INBOX_CARD_MODULES) {
      expect(mod.stencil).toBeDefined();
      expect(mod.expanded).toBeDefined();
      expect('Popup' in mod).toBe(false);
      expect('Face' in mod).toBe(false);
    }
  });

  it.each([
    ['unread', UNREAD_INBOX_CARD, 'expanded-action-queue'],
    ['approvals', APPROVALS_INBOX_CARD, 'expanded-action-queue'],
    ['delivery', DELIVERY_INBOX_CARD, 'expanded-creator-studio'],
  ])(
    'renders %s through ExpandedStencilSurface with zero bubble overflow under stress text',
    (_key, mod, bodyTestId) => {
      const stressInbox = makeInbox({
        notices: [
          makeNotice({ id: 'stress-1', title: LONG_TITLE, body: LONG_BODY, urgency: 'urgent' }),
          makeNotice({ id: 'stress-2', title: LONG_TITLE, body: LONG_BODY, urgency: 'action' }),
        ],
        unread: 2,
      });
      const stressPrefs = makePrefs({
        prefs: {
          ...PHIL_NOTIFY_PREFS_DEFAULTS,
          timezone: 'America/Argentina/Buenos_Aires',
          dailyCap: 15,
        },
      });
      renderExpandedCard(mod, {
        inbox: stressInbox,
        prefsState: stressPrefs,
        onOpenNotice: vi.fn(),
      });
      const layer = screen.getByTestId('expanded-stencil-layer');
      expect(screen.getByTestId(bodyTestId)).toBeInTheDocument();
      assertZeroBubbleOverflow(layer);
    },
  );

  it('routes unread card actions to markAllRead, setRead, and onOpenNotice', async () => {
    const onOpenNotice = vi.fn();
    const { inbox } = renderExpandedCard(UNREAD_INBOX_CARD, { onOpenNotice });

    fireEvent.click(screen.getByRole('button', { name: 'Mark all 2 read' }));
    await waitFor(() => expect(inbox.markAllRead).toHaveBeenCalledTimes(1));

    const openButtons = screen.getAllByRole('button', { name: 'Open task' });
    fireEvent.click(openButtons[0]);
    expect(onOpenNotice).toHaveBeenCalledWith(inbox.notices[0]);

    const markReadButtons = screen.getAllByRole('button', { name: 'Mark read' });
    fireEvent.click(markReadButtons[0]);
    await waitFor(() => expect(inbox.setRead).toHaveBeenCalledWith('n1', true));
  });

  it('filters approvals card to decision notices and hides details in summary visibility', () => {
    renderExpandedCard(APPROVALS_INBOX_CARD, { visibility: 'summary' });
    expect(screen.getByText(/Summary view hides notice details/i)).toBeInTheDocument();
    expect(screen.queryByText('Gifts matched to the books')).toBeNull();
  });

  it('updates delivery preferences through creator-studio chips and saves via prefsState.save', async () => {
    const { prefsState } = renderExpandedCard(DELIVERY_INBOX_CARD);

    fireEvent.click(screen.getByRole('button', { name: '8:00 PM - 8:00 AM' }));
    fireEvent.click(screen.getByRole('button', { name: 'Max 5 / day' }));
    fireEvent.click(screen.getByRole('button', { name: 'In-app + Email' }));

    const saveButtons = screen.getAllByRole('button', { name: 'Save preferences' });
    fireEvent.click(saveButtons[0]);

    await waitFor(() =>
      expect(prefsState.save).toHaveBeenCalledWith({
        ...PHIL_NOTIFY_PREFS_DEFAULTS,
        quietStartMinute: 1200,
        quietEndMinute: 480,
        dailyCap: 5,
        emailEnabled: true,
        smsEnabled: false,
      }),
    );
  });

  it('hides write buttons when readOnlyActor is set', () => {
    renderExpandedCard(UNREAD_INBOX_CARD, { readOnlyActor: 'Workspace Owner' });
    expect(screen.getByTestId('expanded-readonly-note')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Mark all/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mark read' })).toBeNull();
  });

  it('wires cross-card navigation and retry actions across unread, approvals, and delivery', () => {
    const retryInbox = vi.fn();
    const retryPrefs = vi.fn();
    const open = vi.fn();

    const makeCtx = (mod: CardModule): ExpandedStencilContext => ({
      card: mod.card,
      page: 'home',
      visibility: 'full',
      collapse: vi.fn(),
      open,
      readOnlyActor: null,
    });

    const { rerender } = render(
      <InboxCardProvider
        value={{
          inbox: makeInbox({ notices: [], unread: 0, retry: retryInbox }),
          prefsState: makePrefs({ retry: retryPrefs }),
          now: NOW,
        }}
      >
        <ExpandedStencilSurface
          key="unread"
          stencil={UNREAD_INBOX_CARD.expanded!}
          context={makeCtx(UNREAD_INBOX_CARD)}
          title={UNREAD_INBOX_CARD.card.title}
          icon={UNREAD_INBOX_CARD.icon}
          page="home"
          motion="settled"
        />
      </InboxCardProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Delivery settings' }));
    expect(open).toHaveBeenCalledWith('delivery');

    rerender(
      <InboxCardProvider
        value={{
          inbox: makeInbox({ error: true, retry: retryInbox }),
          prefsState: makePrefs({ prefs: null, loadError: true, retry: retryPrefs }),
          now: NOW,
        }}
      >
        <ExpandedStencilSurface
          key="approvals"
          stencil={APPROVALS_INBOX_CARD.expanded!}
          context={makeCtx(APPROVALS_INBOX_CARD)}
          title={APPROVALS_INBOX_CARD.card.title}
          icon={APPROVALS_INBOX_CARD.icon}
          page="home"
          motion="settled"
        />
      </InboxCardProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(retryInbox).toHaveBeenCalledTimes(1);

    rerender(
      <InboxCardProvider
        value={{
          inbox: makeInbox({ retry: retryInbox }),
          prefsState: makePrefs({ prefs: null, loadError: true, retry: retryPrefs }),
          now: NOW,
        }}
      >
        <ExpandedStencilSurface
          key="delivery"
          stencil={DELIVERY_INBOX_CARD.expanded!}
          context={makeCtx(DELIVERY_INBOX_CARD)}
          title={DELIVERY_INBOX_CARD.card.title}
          icon={DELIVERY_INBOX_CARD.icon}
          page="home"
          motion="settled"
        />
      </InboxCardProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(retryPrefs).toHaveBeenCalledTimes(1);
  });
});
