import { describe, expect, it } from 'vitest';
import { friendlyDashboardLinkLabel, resolvePhilLink } from './philMarkdownLinks';

describe('resolvePhilLink (allowlist, never substring guesses)', () => {
  it('resolves every accepted internal spelling to one catalog key', () => {
    expect(resolvePhilLink('/dashboard/grants')).toEqual({ kind: 'internal', target: 'grants' });
    expect(resolvePhilLink('/dashboard?tab=programs')).toEqual({
      kind: 'internal',
      target: 'programs',
    });
    expect(resolvePhilLink('navigate:grants')).toEqual({ kind: 'internal', target: 'grants' });
  });

  it('renders an internal link to an unknown destination as text', () => {
    expect(resolvePhilLink('/dashboard/roadmap')).toEqual({ kind: 'none' });
    expect(resolvePhilLink('/settings/grant-ideas')).toEqual({ kind: 'none' });
  });

  it('keeps an external link external even when its url names a tab', () => {
    expect(resolvePhilLink('https://www.grants.gov/dashboard')).toEqual({
      kind: 'external',
      href: 'https://www.grants.gov/dashboard',
    });
  });

  it('refuses script, data and protocol-relative urls', () => {
    expect(resolvePhilLink('javascript:alert(1)')).toEqual({ kind: 'none' });
    expect(resolvePhilLink('data:text/html,hi')).toEqual({ kind: 'none' });
    expect(resolvePhilLink('//evil.example/dashboard/grants')).toEqual({ kind: 'none' });
  });

  it('routes leaked full mindlight.studio/dashboard URLs internally and never as raw external links', () => {
    expect(resolvePhilLink('https://mindlight.studio/dashboard?tab=grants&view=all')).toEqual({
      kind: 'internal',
      target: 'grants',
    });
    expect(resolvePhilLink('https://www.mindlight.studio/dashboard/programs')).toEqual({
      kind: 'internal',
      target: 'programs',
    });
    expect(resolvePhilLink('https://mindlight.studio/dashboard?unknown=1')).toEqual({
      kind: 'none',
    });
  });

  it('turns raw leaked mindlight.studio/dashboard URL labels into friendly in-app labels', () => {
    expect(
      friendlyDashboardLinkLabel(
        'https://mindlight.studio/dashboard?tab=grants&view=all',
        'grants',
        'https://mindlight.studio/dashboard?tab=grants&view=all',
      ),
    ).toBe('Open Grants');
    expect(
      friendlyDashboardLinkLabel(
        'https://mindlight.studio/dashboard?unknown=1',
        undefined,
        'https://mindlight.studio/dashboard?unknown=1',
      ),
    ).toBe('Mind Light dashboard');
    expect(
      friendlyDashboardLinkLabel(
        'https://mindlight.studio/dashboard?tab=grants',
        'grants',
        'your grant pipeline',
      ),
    ).toBeNull();
    expect(
      friendlyDashboardLinkLabel(
        'https://www.grants.gov/dashboard',
        undefined,
        'https://www.grants.gov/dashboard',
      ),
    ).toBeNull();
  });
});
