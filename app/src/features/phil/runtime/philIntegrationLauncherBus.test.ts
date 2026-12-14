import { describe, expect, it } from 'vitest';
import { CONNECTORS } from '@config/integrations/catalog';
import {
  connectExpectationFor,
  connectShapeFor,
  dispatchIntegrationConnectLaunch,
  normalizeIntegrationProviderAlias,
  PHIL_LAUNCH_INTEGRATION_EVENT,
  type PhilLaunchIntegrationDetail,
  resolveIntegrationLauncherKey,
} from './philIntegrationLauncherBus';

describe('philIntegrationLauncherBus', () => {
  it('maps provider connect shapes and honest user expectations', () => {
    expect(connectShapeFor('quickbooks')).toBe('redirect');
    expect(connectShapeFor('plaid')).toBe('modal');
    expect(connectExpectationFor('quickbooks')).toContain('consent screen');
    expect(connectExpectationFor('plaid')).toContain('opens right here');
  });

  it('normalizes Google Drive and Outlook / OneDrive / Microsoft 365 aliases cleanly', () => {
    expect(normalizeIntegrationProviderAlias('Google Drive')).toBe('googledrive');
    expect(normalizeIntegrationProviderAlias('google_workspace')).toBe('googledrive');
    expect(normalizeIntegrationProviderAlias('Outlook')).toBe('sharepoint');
    expect(normalizeIntegrationProviderAlias('OneDrive')).toBe('sharepoint');
    expect(normalizeIntegrationProviderAlias('Microsoft 365')).toBe('sharepoint');
    expect(normalizeIntegrationProviderAlias('  ')).toBe('');
    expect(normalizeIntegrationProviderAlias('QuickBooks')).toBe('QuickBooks');
  });

  it('resolves inline launcher keys and falls back to null for Settings-backed cloud drives', () => {
    expect(resolveIntegrationLauncherKey('QBO')).toBe('quickbooks');
    expect(resolveIntegrationLauncherKey('bank account')).toBe('plaid');
    expect(resolveIntegrationLauncherKey('Salesforce NPSP')).toBe('salesforce');
    expect(resolveIntegrationLauncherKey('Givebutter CRM')).toBe('givebutter-crm');
    expect(resolveIntegrationLauncherKey('Google Drive')).toBeNull();
    expect(resolveIntegrationLauncherKey('Outlook')).toBeNull();
    expect(resolveIntegrationLauncherKey('unknown-tool')).toBeNull();
  });

  it('dispatches phil-launch-integration and returns true only when handled by a listener', () => {
    expect(dispatchIntegrationConnectLaunch('Google Drive', 'Connect Google Drive')).toBe(false);
    expect(dispatchIntegrationConnectLaunch('QuickBooks', 'Connect QuickBooks')).toBe(false);

    const listener = (event: Event) => {
      const custom = event as CustomEvent<PhilLaunchIntegrationDetail>;
      if (custom.detail.provider === 'plaid') {
        custom.detail.handled = true;
      }
    };
    window.addEventListener(PHIL_LAUNCH_INTEGRATION_EVENT, listener);
    try {
      expect(dispatchIntegrationConnectLaunch('Plaid', 'Connect Bank')).toBe(true);
    } finally {
      window.removeEventListener(PHIL_LAUNCH_INTEGRATION_EVENT, listener);
    }
  });

  it('resolves every catalog connector outside Settings-backed cloud drives for inline launch', () => {
    const inlineCatalog = CONNECTORS.filter(
      (c) => c.key !== 'googledrive' && c.key !== 'sharepoint',
    );
    expect(inlineCatalog.length).toBeGreaterThanOrEqual(95);
    for (const spec of inlineCatalog) {
      const byKey = resolveIntegrationLauncherKey(spec.key);
      const byName = resolveIntegrationLauncherKey(spec.name);
      expect(byKey, `expected catalog key "${spec.key}" to resolve`).toBeTruthy();
      expect(byName, `expected catalog name "${spec.name}" to resolve`).toBeTruthy();
      expect(connectExpectationFor(byKey!)).toBeTruthy();
    }
    expect(resolveIntegrationLauncherKey('Keela')).toBe('keela');
    expect(resolveIntegrationLauncherKey('PayBee')).toBe('paybee');
    expect(resolveIntegrationLauncherKey('Monday.com')).toBe('monday');
    expect(resolveIntegrationLauncherKey('Apricot')).toBe('apricot');
    expect(resolveIntegrationLauncherKey('Gusto')).toBe('gusto');
  });
});
