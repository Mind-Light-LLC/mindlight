import { afterEach, describe, expect, it } from 'vitest';
import {
  SPA_SHELL_ATTR,
  clearSpaShellMismatch,
  isDashboardSpaRoute,
  normalizeSpaRoutePath,
  resolvePrerenderMismatchShell,
} from './spaShellGuard';

afterEach(() => {
  document.documentElement.removeAttribute(SPA_SHELL_ATTR);
  document.head.innerHTML = '';
  document.body.innerHTML = '<div id="root"></div>';
});

describe('spaShellGuard', () => {
  it('normalizes root, index.html, and trailing slashes consistently', () => {
    expect(normalizeSpaRoutePath('/')).toBe('/');
    expect(normalizeSpaRoutePath('/index.html')).toBe('/');
    expect(normalizeSpaRoutePath('/pricing/')).toBe('/pricing');
    expect(normalizeSpaRoutePath('/dashboard/org-1/')).toBe('/dashboard/org-1');
  });

  it('detects dashboard routes and legacy manage aliases', () => {
    expect(isDashboardSpaRoute('/dashboard')).toBe(true);
    expect(isDashboardSpaRoute('/dashboard/san-pedro')).toBe(true);
    expect(isDashboardSpaRoute('/dashboard-v2')).toBe(true);
    expect(isDashboardSpaRoute('/manage/san-pedro')).toBe(true);
    expect(isDashboardSpaRoute('/')).toBe(false);
    expect(isDashboardSpaRoute('/pricing')).toBe(false);
  });

  it('leaves matching prerendered routes untouched and flags SPA fallback mismatches', () => {
    expect(resolvePrerenderMismatchShell('/', 'https://www.mindlight.studio')).toBeNull();
    expect(resolvePrerenderMismatchShell('/pricing', 'https://www.mindlight.studio/pricing')).toBe(
      null,
    );
    expect(resolvePrerenderMismatchShell('/dashboard/org-1', 'https://www.mindlight.studio')).toBe(
      'dashboard',
    );
    expect(resolvePrerenderMismatchShell('/login', 'https://www.mindlight.studio')).toBe('app');
    expect(resolvePrerenderMismatchShell('/dashboard/org-1', ':::not-a-url:::')).toBe('dashboard');
  });

  it('clears prerendered fallback children and removes data-spa-shell on mount', () => {
    document.documentElement.setAttribute(SPA_SHELL_ATTR, 'dashboard');
    document.body.innerHTML = '<div id="root"><section id="sec-hero">Homepage hero</section></div>';

    const root = document.getElementById('root');
    clearSpaShellMismatch(document, root);

    expect(document.documentElement.hasAttribute(SPA_SHELL_ATTR)).toBe(false);
    expect(root?.innerHTML).toBe('');
  });

  it('leaves prerendered markup intact when data-spa-shell was not set', () => {
    document.body.innerHTML = '<div id="root"><section id="sec-hero">Homepage hero</section></div>';

    const root = document.getElementById('root');
    clearSpaShellMismatch(document, root);

    expect(document.documentElement.hasAttribute(SPA_SHELL_ATTR)).toBe(false);
    expect(root?.querySelector('#sec-hero')).not.toBeNull();
  });
});
