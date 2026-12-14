import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('@lib/monitoring', () => ({
  trackEvent: vi.fn(),
}));

import { trackEvent } from '@lib/monitoring';
import {
  dispatchPhilConnectorIntake,
  dispatchVaultPortalLogin,
  trackConnectorDrawerOpened,
  trackConnectorSetupClicked,
  trackDrawerCsvImportStarted,
} from './connectToolsTelemetry';
import type { ConnectorSpec } from '@config/integrations/catalog';

const SAMPLE_SPEC: ConnectorSpec = {
  key: 'quickbooks',
  name: 'QuickBooks Online',
  category: 'Finance',
  syncs: 'accounts and transactions',
  add: 'Connect via OAuth.',
} as ConnectorSpec;

describe('connectToolsTelemetry', () => {
  beforeEach(() => vi.clearAllMocks());

  it('tracks drawer open, connector setup click, and CSV import start without filenames', () => {
    trackConnectorDrawerOpened('recommended', true);
    expect(trackEvent).toHaveBeenCalledWith('connector_drawer_opened', {
      filter: 'recommended',
      has_stack_plan: true,
    });

    trackConnectorSetupClicked('quickbooks', 'direct_connect', 'mirrored');
    expect(trackEvent).toHaveBeenCalledWith('connector_setup_clicked', {
      provider: 'quickbooks',
      route: 'direct_connect',
      custody: 'mirrored',
    });

    trackDrawerCsvImportStarted('keela', 'adopted', 4096);
    expect(trackEvent).toHaveBeenCalledWith('csv_import_started', {
      source: 'connect_tools_drawer',
      provider: 'keela',
      custody: 'adopted',
      file_size_bytes: 4096,
    });
  });

  it('dispatches Phil connector intake and vault portal login window events', () => {
    const events: CustomEvent[] = [];
    const onPhil = (e: Event) => events.push(e as CustomEvent);
    const onVault = (e: Event) => events.push(e as CustomEvent);
    window.addEventListener('open-phil', onPhil);
    window.addEventListener('phil-launch-vault-login', onVault);

    dispatchPhilConnectorIntake(SAMPLE_SPEC, 'mirrored');
    dispatchVaultPortalLogin(SAMPLE_SPEC, 'intuit.com', 'mirrored');

    window.removeEventListener('open-phil', onPhil);
    window.removeEventListener('phil-launch-vault-login', onVault);

    expect(events).toHaveLength(2);
    expect(events[0]?.type).toBe('open-phil');
    expect(events[1]?.type).toBe('phil-launch-vault-login');
  });
});
