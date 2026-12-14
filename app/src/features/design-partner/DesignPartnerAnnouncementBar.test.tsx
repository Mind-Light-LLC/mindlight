import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, renderHook, act, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

import DesignPartnerAnnouncementBar from './DesignPartnerAnnouncementBar';
import { useAnnouncementDismissal } from './useAnnouncementDismissal';
import { getRouteShellMeta } from '@/app/shell/routeShell';

const STORAGE_KEY = 'ml.announcement.design-partner.dismissed';

describe('DesignPartnerAnnouncementBar', () => {
  it('sends the visitor to the design partner page', () => {
    render(
      <MemoryRouter>
        <DesignPartnerAnnouncementBar onDismiss={() => {}} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: /learn more/i }).getAttribute('href')).toBe(
      '/design-partner',
    );
  });

  it('offers a way out', () => {
    const onDismiss = vi.fn();
    render(
      <MemoryRouter>
        <DesignPartnerAnnouncementBar onDismiss={onDismiss} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: /dismiss/i }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('useAnnouncementDismissal', () => {
  beforeEach(() => {
    window.localStorage.removeItem(STORAGE_KEY);
  });

  it('is hidden on routes the shell says are not eligible', () => {
    const { result } = renderHook(() => useAnnouncementDismissal(false));
    expect(result.current.visible).toBe(false);
  });

  it('shows on an eligible route until it is dismissed', () => {
    const { result } = renderHook(() => useAnnouncementDismissal(true));
    expect(result.current.visible).toBe(true);

    act(() => result.current.dismiss());
    expect(result.current.visible).toBe(false);
  });

  it('remembers the dismissal across mounts, so it does not nag', () => {
    const first = renderHook(() => useAnnouncementDismissal(true));
    act(() => first.result.current.dismiss());
    first.unmount();

    const second = renderHook(() => useAnnouncementDismissal(true));
    expect(second.result.current.visible).toBe(false);
  });

  it('never shows on a phone, whatever the route says', () => {
    // The strip is 38px tall and ellipsises its own sentence there, so a phone
    // visitor sees a gold band and half a pitch. Recruiting a design partner
    // from a cold mobile visit is not worth that.
    const { result } = renderHook(() => useAnnouncementDismissal(true, true));
    expect(result.current.visible).toBe(false);
  });

  it('keeps the bar and the nav offset reading one answer', () => {
    // Both the bar and Navbar's topOffset read `visible`. A bar hidden while
    // the nav is still pushed down by 38px leaves a gold-free gap under the
    // notch, which is why the device rule lives in the hook and not at the
    // call site.
    const phone = renderHook(() => useAnnouncementDismissal(true, true));
    const desktop = renderHook(() => useAnnouncementDismissal(true, false));
    expect([phone.result.current.visible, desktop.result.current.visible]).toEqual([false, true]);
  });

  it('still shows when localStorage is unavailable, rather than failing closed', () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });

    const { result } = renderHook(() => useAnnouncementDismissal(true));
    expect(result.current.visible).toBe(true);
    // Dismissing must not throw even though the write fails.
    act(() => result.current.dismiss());
    expect(result.current.visible).toBe(false);

    getItem.mockRestore();
    setItem.mockRestore();
  });
});

describe('getRouteShellMeta announcement gating', () => {
  it('shows the bar on the homepage only', () => {
    expect(getRouteShellMeta('/').showAnnouncementBar).toBe(true);
    expect(getRouteShellMeta('/pricing').showAnnouncementBar).toBe(false);
    expect(getRouteShellMeta('/design-partner').showAnnouncementBar).toBe(false);
  });

  it('never shows the bar where the nav is hidden, since it is positioned against it', () => {
    for (const path of ['/login', '/onboarding', '/map', '/dashboard']) {
      const meta = getRouteShellMeta(path);
      expect(meta.showGlobalNav, `${path} nav`).toBe(false);
      expect(meta.showAnnouncementBar, `${path} bar`).toBe(false);
    }
  });

  it('is suppressed with the rest of the chrome for embedded giving', () => {
    const meta = getRouteShellMeta('/', { embedGivingChromeStrip: true });
    expect(meta.showAnnouncementBar).toBe(false);
  });
});
