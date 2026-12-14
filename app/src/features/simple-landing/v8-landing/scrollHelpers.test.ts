// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LANDING_COPYRIGHT_NOTICE,
  landingLegalHref,
  parseLandingLegalTab,
  scrollToLandingSection,
} from './scrollHelpers';

describe('scrollToLandingSection', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('scrolls to top and focuses the hero search input when targeting #sec-hero', () => {
    const scrollToSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    document.body.innerHTML = '<section id="sec-hero"><input type="search" /></section>';
    const input = document.querySelector<HTMLInputElement>('#sec-hero input')!;
    const focusSpy = vi.spyOn(input, 'focus');

    scrollToLandingSection('#sec-hero', false);
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    expect(focusSpy).toHaveBeenCalledTimes(1);
  });

  it('scrolls target sections into view and focuses them with preventScroll', () => {
    document.body.innerHTML = '<section id="sec-pricing" tabindex="-1"></section>';
    const section = document.querySelector<HTMLElement>('#sec-pricing')!;
    const scrollIntoViewMock = vi.fn();
    section.scrollIntoView = scrollIntoViewMock;
    const focusSpy = vi.spyOn(section, 'focus');

    scrollToLandingSection('#sec-pricing', true);
    expect(scrollIntoViewMock).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' });
    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
  });

  it('parses valid in-page legal tabs and builds canonical query hrefs and copyright notice', () => {
    expect(parseLandingLegalTab('privacy')).toBe('privacy');
    expect(parseLandingLegalTab('TERMS')).toBe('terms');
    expect(parseLandingLegalTab(' legal ')).toBe('legal');
    expect(parseLandingLegalTab('unknown')).toBeNull();
    expect(parseLandingLegalTab(null)).toBeNull();

    expect(landingLegalHref('privacy')).toBe('/?legal=privacy');
    expect(landingLegalHref('terms')).toBe('/?legal=terms');
    expect(landingLegalHref('legal')).toBe('/?legal=legal');
    expect(LANDING_COPYRIGHT_NOTICE).toBe(
      '© 2026 Mind Light, P.B.C. · mindlight.studio · US-FED & US-CA',
    );
  });
});
