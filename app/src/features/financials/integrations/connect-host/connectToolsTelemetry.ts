import type { ConnectorCustodyMode } from '@api/domains/integrations';
import type { ConnectorSpec } from '@config/integrations/catalog';
import { PHIL_LAUNCH_VAULT_LOGIN_EVENT, type PhilLaunchVaultLoginDetail } from '@features/phil';
import { trackEvent } from '@lib/monitoring';
import type { ConnectToolsFilterTab, ToolActionRoute } from './connectToolsV8Data';

export function trackConnectorDrawerOpened(
  filter: ConnectToolsFilterTab,
  hasStackPlan: boolean,
): void {
  trackEvent('connector_drawer_opened', { filter, has_stack_plan: hasStackPlan });
}

export function trackConnectorSetupClicked(
  provider: string,
  route: ToolActionRoute,
  custody?: ConnectorCustodyMode,
): void {
  trackEvent('connector_setup_clicked', { provider, route, custody: custody ?? 'default' });
}

export function trackDrawerCsvImportStarted(
  provider: string,
  custody: ConnectorCustodyMode,
  fileSizeBytes: number,
): void {
  trackEvent('csv_import_started', {
    source: 'connect_tools_drawer',
    provider,
    custody,
    file_size_bytes: fileSizeBytes,
  });
}

export function dispatchPhilConnectorIntake(
  spec: ConnectorSpec,
  custody?: ConnectorCustodyMode,
): void {
  const prompt = `Help me import or connect our ${spec.name} records (${spec.syncs}). ${spec.add}`;
  const connectorIntake = {
    key: spec.key,
    name: spec.name,
    add: spec.add,
    syncs: spec.syncs,
    ...(custody ? { custody } : {}),
  };
  const detail = { prompt, modeKey: 'phil', sourceContext: { connectorIntake } };
  window.dispatchEvent(new CustomEvent('open-phil', { detail }));
}

export function dispatchVaultPortalLogin(
  spec: ConnectorSpec,
  domain: string,
  custody?: ConnectorCustodyMode,
): void {
  const detail: PhilLaunchVaultLoginDetail = {
    providerKey: spec.key,
    providerName: spec.name,
    domain,
    syncSummary: spec.syncs,
    initialView: 'login',
    ...(custody ? { custody } : {}),
  };
  window.dispatchEvent(new CustomEvent(PHIL_LAUNCH_VAULT_LOGIN_EVENT, { detail }));
}
