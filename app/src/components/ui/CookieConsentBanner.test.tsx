import React from 'react';
import { MemoryRouter } from 'react-router';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  COOKIE_CONSENT_EVENT,
  COOKIE_CONSENT_KEY,
  COOKIE_CONSENT_VERSION,
} from '@lib/cookieConsent';
import CookieConsentBanner from './CookieConsentBanner';

const onConsent = vi.fn<(event: Event) => void>();

function mount() {
  render(
    <MemoryRouter>
      <CookieConsentBanner />
    </MemoryRouter>,
  );
}
async function reveal() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2100);
  });
}
function savedConsent(): unknown {
  const stored = localStorage.getItem(COOKIE_CONSENT_KEY);
  return stored ? JSON.parse(stored) : null;
}
function expectSaved(analytics: boolean, functional: boolean) {
  const saved = savedConsent();
  expect(saved).toEqual({
    version: COOKIE_CONSENT_VERSION,
    essential: true,
    analytics,
    functional,
    timestamp: expect.any(String),
  });
  expect(onConsent).toHaveBeenCalledTimes(1);
  const event = onConsent.mock.calls[0]?.[0];
  expect(event).toBeInstanceOf(CustomEvent);
  expect((event as CustomEvent<unknown>).detail).toEqual(saved);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-09-13T00:00:00Z'));
  vi.clearAllMocks();
  localStorage.clear();
  window.addEventListener(COOKIE_CONSENT_EVENT, onConsent);
});
afterEach(() => {
  cleanup();
  window.removeEventListener(COOKIE_CONSENT_EVENT, onConsent);
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe('CookieConsentBanner choices', () => {
  it('delays a fresh prompt without recording a choice', async () => {
    mount();
    expect(screen.queryByRole('button', { name: 'Accept All' })).toBeNull();
    await reveal();
    expect(screen.getByRole('button', { name: 'Accept All' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Essential Only' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Customize' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(savedConsent()).toBeNull();
    expect(onConsent).not.toHaveBeenCalled();
  });

  it('keeps a current saved consent dismissed', async () => {
    localStorage.setItem(
      COOKIE_CONSENT_KEY,
      JSON.stringify({
        version: COOKIE_CONSENT_VERSION,
        essential: true,
        analytics: false,
        functional: true,
      }),
    );
    mount();
    await reveal();
    expect(screen.queryByRole('button', { name: 'Accept All' })).toBeNull();
    expect(onConsent).not.toHaveBeenCalled();
  });

  it.each(['{broken', JSON.stringify({ version: 'outdated' })])(
    'shows a new choice when stored consent is unreadable or outdated: %s',
    async (stored) => {
      localStorage.setItem(COOKIE_CONSENT_KEY, stored);
      mount();
      await reveal();
      expect(screen.getByRole('button', { name: 'Accept All' })).toBeInTheDocument();
      expect(onConsent).not.toHaveBeenCalled();
    },
  );

  it('preserves the accept-all payload and emits the saved receipt once', async () => {
    mount();
    await reveal();
    fireEvent.click(screen.getByRole('button', { name: 'Accept All' }));
    expectSaved(true, true);
  });

  it('preserves the existing essential-only payload and event', async () => {
    mount();
    await reveal();
    fireEvent.click(screen.getByRole('button', { name: 'Essential Only' }));
    expectSaved(false, true);
  });

  it('names both optional switches and saves only the chosen settings', async () => {
    mount();
    await reveal();
    fireEvent.click(screen.getByRole('button', { name: 'Customize' }));
    expect(screen.getByRole('button', { name: 'Less' })).toHaveAttribute('aria-expanded', 'true');
    const analytics = screen.getByRole('switch', { name: 'Analytics' });
    const functional = screen.getByRole('switch', { name: 'Functional' });
    expect(analytics).toHaveAttribute('aria-checked', 'true');
    expect(functional).toHaveAttribute('aria-checked', 'true');
    expect(analytics).toHaveAttribute('type', 'button');
    expect(functional).toHaveAttribute('type', 'button');
    expect(screen.queryByRole('switch', { name: 'Essential' })).toBeNull();
    fireEvent.click(analytics);
    fireEvent.click(functional);
    expect(analytics).toHaveAttribute('aria-checked', 'false');
    expect(functional).toHaveAttribute('aria-checked', 'false');
    expect(savedConsent()).toBeNull();
    expect(onConsent).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Save Preferences' }));
    expectSaved(false, false);
  });

  it('retains unsaved preferences when the panel is collapsed and reopened', async () => {
    mount();
    await reveal();
    fireEvent.click(screen.getByRole('button', { name: 'Customize' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Analytics' }));
    fireEvent.click(screen.getByRole('button', { name: 'Less' }));
    fireEvent.click(screen.getByRole('button', { name: 'Customize' }));
    expect(screen.getByRole('switch', { name: 'Analytics' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(screen.getByRole('switch', { name: 'Functional' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(savedConsent()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save Preferences' }));
    expectSaved(false, true);
  });
});
