import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PHIL_NOTIFY_PREFS_DEFAULTS } from '@api';
import { InboxCardProvider, useInboxCardContext } from './inboxCardContext';

function Consumer() {
  const ctx = useInboxCardContext();
  return (
    <div>
      <span data-testid="unread">{ctx.inbox.unread}</span>
      <span data-testid="cap">{ctx.prefsState.prefs?.dailyCap ?? 'none'}</span>
    </div>
  );
}

describe('InboxCardContext', () => {
  it('provides safe default values outside a provider', () => {
    render(<Consumer />);
    expect(screen.getByTestId('unread')).toHaveTextContent('0');
    expect(screen.getByTestId('cap')).toHaveTextContent('none');
  });

  it('exposes injected inbox and prefs state inside InboxCardProvider', () => {
    render(
      <InboxCardProvider
        value={{
          inbox: {
            notices: [],
            unread: 4,
            loading: false,
            error: false,
            ready: true,
            scope: 'org-1',
            setRead: vi.fn().mockResolvedValue(undefined),
            markAllRead: vi.fn().mockResolvedValue(undefined),
          },
          prefsState: {
            prefs: { ...PHIL_NOTIFY_PREFS_DEFAULTS, dailyCap: 5 },
            loading: false,
            loadError: false,
            saving: false,
            saveError: null,
            save: vi.fn().mockResolvedValue(true),
          },
          now: () => new Date('2026-10-19T12:00:00Z'),
        }}
      >
        <Consumer />
      </InboxCardProvider>,
    );
    expect(screen.getByTestId('unread')).toHaveTextContent('4');
    expect(screen.getByTestId('cap')).toHaveTextContent('5');
  });
});
