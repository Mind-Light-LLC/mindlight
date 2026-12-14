import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PhilNotice } from '@api';
import type { PhilInboxState } from './usePhilInbox';
import { usePhilNoticeAlert } from './usePhilNoticeAlert';

const notice = (id: string, over: Partial<PhilNotice> = {}): PhilNotice => ({
  id,
  sourceKind: 'task_run',
  title: id,
  body: null,
  urgency: 'info',
  linkPath: '/dashboard?tab=home',
  readAt: null,
  createdAt: '2026-12-09T12:00:00Z',
  sms: null,
  email: null,
  ...over,
});

const inbox = (notices: PhilNotice[], over: Partial<PhilInboxState> = {}): PhilInboxState => ({
  notices,
  unread: notices.filter((n) => n.readAt === null).length,
  loading: false,
  error: false,
  ready: true,
  scope: 'org-1',
  setRead: vi.fn(),
  markAllRead: vi.fn(),
  ...over,
});

function setup(initial: PhilInboxState) {
  return renderHook(({ state }) => usePhilNoticeAlert(state), {
    initialProps: { state: initial },
  });
}

describe('usePhilNoticeAlert', () => {
  it('never pops up what was already waiting when the inbox first loaded', () => {
    const { result } = setup(inbox([notice('waiting')]));
    expect(result.current.alert).toBeNull();
  });

  it('waits for the first successful read before taking its baseline', () => {
    const { result, rerender } = setup(inbox([], { ready: false }));
    rerender({ state: inbox([notice('waiting')]) });
    expect(result.current.alert).toBeNull();
  });

  it('pops up the newest notice that arrives on a later read', () => {
    const { result, rerender } = setup(inbox([notice('old')]));
    rerender({
      state: inbox([
        notice('new-1', { createdAt: '2026-12-09T12:01:00Z' }),
        notice('new-2', { createdAt: '2026-12-09T12:02:00Z' }),
        notice('old'),
      ]),
    });
    expect(result.current.alert?.id).toBe('new-2');
  });

  it('hides on Later and stays hidden for that notice', () => {
    const { result, rerender } = setup(inbox([]));
    const arrived = inbox([notice('n1')]);
    rerender({ state: arrived });
    expect(result.current.alert?.id).toBe('n1');
    act(() => result.current.dismiss());
    expect(result.current.alert).toBeNull();
    rerender({ state: inbox([notice('n1')]) });
    expect(result.current.alert).toBeNull();
  });

  it('drops the card once the notice is read anywhere', () => {
    const { result, rerender } = setup(inbox([]));
    rerender({ state: inbox([notice('n1')]) });
    expect(result.current.alert?.id).toBe('n1');
    rerender({ state: inbox([notice('n1', { readAt: '2026-12-09T12:03:00Z' })]) });
    expect(result.current.alert).toBeNull();
  });

  it('takes a fresh baseline when the workspace changes', () => {
    const { result, rerender } = setup(inbox([]));
    rerender({ state: inbox([notice('other-org')], { scope: 'org-2' }) });
    expect(result.current.alert).toBeNull();
  });
});
