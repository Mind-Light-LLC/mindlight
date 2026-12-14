import { describe, expect, it } from 'vitest';
import {
  isReplaySafePublicMarketingRoute,
  isValidMlAction,
  resolveDelegatedClickAction,
  sanitizePosthogProperties,
  sanitizeWorkspaceTabForTelemetry,
  shouldUnmaskReplayElement,
} from './monitoringActions';

describe('monitoringActions', () => {
  describe('isValidMlAction', () => {
    it('accepts short static action slugs and rejects PII-like strings', () => {
      expect(isValidMlAction('rail.tab.grants')).toBe(true);
      expect(isValidMlAction('onboarding.step.overview_ein')).toBe(true);
      expect(isValidMlAction('csv.dropzone_browse')).toBe(true);
      expect(isValidMlAction('')).toBe(false);
      expect(isValidMlAction('Jane Doe')).toBe(false);
      expect(isValidMlAction('donor@example.org')).toBe(false);
      expect(isValidMlAction('rail.11111111-2222-4333-8444-555555555555')).toBe(false);
    });
  });

  describe('isReplaySafePublicMarketingRoute', () => {
    it('allows pure public marketing and trust pages', () => {
      for (const route of [
        '/',
        '/pricing',
        '/pricing/',
        '/about',
        '/developers',
        '/status',
        '/privacy-policy',
        '/solutions/grants',
        '/trust/security',
      ]) {
        expect(isReplaySafePublicMarketingRoute(route), route).toBe(true);
      }
    });

    it('blocks workspace, giving, volunteer, auth, map, and check-in routes', () => {
      for (const route of [
        '/dashboard',
        '/manage/np-1',
        '/donate/org/campaign',
        '/volunteer/org',
        '/map',
        '/donormap',
        '/login',
        '/onboarding',
        '/workspace-verification/np-1',
        '/tickets/order-1',
        '/checkin/tok-1',
        '/send/tok-1',
      ]) {
        expect(isReplaySafePublicMarketingRoute(route), route).toBe(false);
      }
    });
  });

  describe('shouldUnmaskReplayElement', () => {
    it('reveals [data-ph-safe] text unless inside an input, table, or [data-ph-mask]', () => {
      const root = document.createElement('div');
      root.setAttribute('data-ph-safe', '');
      root.innerHTML = `
        <h2 id="heading">Grants</h2>
        <input id="inp" value="Secret" />
        <table><tr><td id="cell">Jane Doe</td></tr></table>
        <div data-ph-mask=""><span id="masked">Survivor note</span></div>
      `;
      expect(shouldUnmaskReplayElement(root.querySelector('#heading'))).toBe(true);
      expect(shouldUnmaskReplayElement(root.querySelector('#inp'))).toBe(false);
      expect(shouldUnmaskReplayElement(root.querySelector('#cell'))).toBe(false);
      expect(shouldUnmaskReplayElement(root.querySelector('#masked'))).toBe(false);
    });

    it('reveals built-in rail buttons while keeping custom workspaces and org names masked', () => {
      const nav = document.createElement('nav');
      nav.innerHTML = `
        <div class="org"><b id="org-name">Narika</b></div>
        <button data-testid="grid-nav-grants"><span id="grants-lbl">Grants</span></button>
        <button data-testid="grid-nav-custom:shelter"><span id="custom-lbl">Shelter Intake</span></button>
        <button data-testid="scene-rail-settings"><span id="settings-lbl">Settings</span></button>
      `;
      expect(shouldUnmaskReplayElement(nav.querySelector('#org-name'))).toBe(false);
      expect(shouldUnmaskReplayElement(nav.querySelector('#grants-lbl'))).toBe(true);
      expect(shouldUnmaskReplayElement(nav.querySelector('#custom-lbl'))).toBe(false);
      expect(shouldUnmaskReplayElement(nav.querySelector('#settings-lbl'))).toBe(true);
    });
  });

  describe('sanitizePosthogProperties', () => {
    it('strips raw DOM text/elements while promoting valid data-ml-action slugs', () => {
      const out = sanitizePosthogProperties({
        $el_text: 'Jane Doe $500',
        $elements: [{ tag_name: 'button' }],
        $elements_chain: 'button',
        $element_selectors: ['.donor-row'],
        'data-ml-action': 'approvals.approve',
        route: '/dashboard',
      });
      expect(out).toEqual({
        ml_action: 'approvals.approve',
        route: '/dashboard',
      });
    });

    it('drops invalid ml_action or data-ml-action values containing spaces or emails', () => {
      const out = sanitizePosthogProperties({
        'data-ml-action': 'Approve Jane Doe',
        ml_action: 'jane@example.org',
        surface: 'Bad Surface Name',
        keep: 1,
      });
      expect(out).toEqual({ keep: 1 });
    });
  });

  describe('resolveDelegatedClickAction', () => {
    it('extracts explicit [data-ml-action] and optional [data-ml-surface]', () => {
      const wrap = document.createElement('div');
      wrap.setAttribute('data-ml-surface', 'connect_drawer');
      wrap.innerHTML = `<button data-ml-action="connector.open_vault"><span id="inner">Vault</span></button>`;
      expect(resolveDelegatedClickAction(wrap.querySelector('#inner'))).toEqual({
        action: 'connector.open_vault',
        surface: 'connect_drawer',
      });
    });

    it('maps built-in rail testids and anonymizes custom workspace pills', () => {
      const nav = document.createElement('div');
      nav.innerHTML = `
        <button data-testid="grid-nav-financials"><span id="fin">Finances</span></button>
        <button data-testid="grid-nav-custom:secret-room"><span id="cust">Room</span></button>
      `;
      expect(resolveDelegatedClickAction(nav.querySelector('#fin'))).toEqual({
        action: 'rail.tab.financials',
        surface: 'workspace_rail',
      });
      expect(resolveDelegatedClickAction(nav.querySelector('#cust'))).toEqual({
        action: 'rail.tab.custom',
        surface: 'workspace_rail',
      });
    });
  });

  describe('sanitizeWorkspaceTabForTelemetry', () => {
    it('preserves standard tabs and collapses custom workspace ids', () => {
      expect(sanitizeWorkspaceTabForTelemetry('grants')).toBe('grants');
      expect(sanitizeWorkspaceTabForTelemetry('phil:overview')).toBe('phil:overview');
      expect(
        sanitizeWorkspaceTabForTelemetry('programs:workspace:11111111-2222-4333-8444-555555555555'),
      ).toBe('programs:custom_workspace');
    });
  });
});
