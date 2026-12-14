import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  openSidePortal: vi.fn(),
  dispatchDashboardTabNavigation: vi.fn(),
  dispatchDashboardSettingsNavigation: vi.fn(),
}));

vi.mock('@features/phil', () => ({
  openSidePortal: mocks.openSidePortal,
}));

vi.mock('@lib/dashboardNavigation', () => ({
  dispatchDashboardTabNavigation: mocks.dispatchDashboardTabNavigation,
  dispatchDashboardSettingsNavigation: mocks.dispatchDashboardSettingsNavigation,
}));

import { countOf, doorAction, faceRead, headerUsd, openDoor, pillUsd } from './financeExpanded';

describe('financeExpanded helpers', () => {
  it('formats money for pills and headers', () => {
    expect(pillUsd(148400)).toBe('$148.4K');
    expect(headerUsd(148400)).toBe('$148,400');
  });

  it('maps face states to expanded read flags', () => {
    expect(faceRead('loading', 'Failed.')).toEqual({ loading: true });
    expect(faceRead('error', 'Failed.')).toEqual({ error: 'Failed.' });
    expect(faceRead('ready', 'Failed.')).toEqual({});
    expect(faceRead('empty', 'Failed.')).toEqual({});
  });

  it('builds quiet door actions and routes card, tab, settings, connect, and brief doors', () => {
    expect(doorAction('card:funds', 'Open funds')).toEqual({
      id: 'card:funds',
      label: 'Open funds',
      tone: 'outline',
    });

    const open = vi.fn();
    const collapse = vi.fn();
    const openDashboardTab = vi.fn();
    openDoor('card:funds', { open }, { openDashboardTab });
    expect(open).toHaveBeenCalledWith('funds');
    expect(openDashboardTab).not.toHaveBeenCalled();

    openDoor('tab:donors', { open }, { openDashboardTab });
    expect(openDashboardTab).toHaveBeenCalledWith('donors');

    const prevWindow = globalThis.window;
    const dispatched: Event[] = [];
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        dispatchEvent: (ev: Event) => {
          dispatched.push(ev);
          return true;
        },
      },
    });
    try {
      openDoor('tab:donors', { open }, { openDashboardTab: null });
      expect(mocks.dispatchDashboardTabNavigation).toHaveBeenCalledWith('donors');

      openDoor('settings:integrations', { open }, { openDashboardTab: null });
      expect(mocks.dispatchDashboardSettingsNavigation).toHaveBeenCalledWith('integrations');

      openDoor(
        'connect:tools',
        { open, card: { key: 'runway', title: 'Cash on hand' } as never },
        { openDashboardTab: null },
      );
      expect(dispatched).toHaveLength(1);
      expect(dispatched[0]?.type).toBe('ml-open-connect-tools-modal');
    } finally {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: prevWindow });
    }

    openDoor(
      'brief:runway',
      { open, collapse, card: { key: 'runway', title: 'Cash on hand' } as never },
      {
        openDashboardTab: null,
        nonprofitId: 'org-1',
        nonprofit: { id: 'org-1', name: 'Test Org' },
      },
    );
    expect(mocks.openSidePortal).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'open',
        tab: 'live_draft',
        liveDraft: expect.objectContaining({
          title: 'Cash on hand · Finance Brief',
        }),
      }),
    );
  });

  it('pluralizes counts', () => {
    expect(countOf(1, 'fund')).toBe('1 fund');
    expect(countOf(3, 'fund')).toBe('3 funds');
  });
});
