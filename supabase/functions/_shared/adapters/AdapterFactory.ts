import { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { ConnectorAdapter } from '../connectorContract.ts';
import { BloomerangAdapter } from './BloomerangAdapter.ts';
import { SalesforceAdapter } from './SalesforceAdapter.ts';
import { LGLAdapter } from './LGLAdapter.ts';
import { QuickBooksAdapter } from './QuickBooksAdapter.ts';
import { PlaidAdapter } from './PlaidAdapter.ts';
import { DonorPerfectAdapter } from './DonorPerfectAdapter.ts';
import { HubSpotAdapter } from './HubSpotAdapter.ts';
import { MailchimpAdapter } from './MailchimpAdapter.ts';
import { BlackbaudAdapter } from './BlackbaudAdapter.ts';
import { FinancialEdgeAdapter } from './FinancialEdgeAdapter.ts';
import { NeonAdapter } from './NeonAdapter.ts';
import { KindfulAdapter } from './KindfulAdapter.ts';
import { MondayAdapter } from './MondayAdapter.ts';
import { SpecDrivenAdapter } from './SpecDrivenAdapter.ts';
import { findBrowserLoginCatalogEntry, VaultBrowserAdapter } from './VaultBrowserAdapter.ts';
import { normalizeProviderKey } from '../connectorGovernance.ts';
import { getIntegrationConnector } from '../connectorPlatform.ts';
import { specFor } from '../connectors/specs/index.ts';
import type { ConnectorSpec } from '../connectors/types.ts';
import {
  assertAllowedConnectorBaseUrl,
  getBuiltinDynamicConnectorSpec,
  loadDynamicConnectorSpec,
} from '../connectors/dynamicSpecRegistry.ts';

export class AdapterFactory {
  /**
   * Creates a modern adapter instance based on the provider name.
   * When an optional human-confirmed `dynamicSpec` is passed, it is validated
   * against the vendor SSRF allowlist and executed by `SpecDrivenAdapter`.
   */
  static getAdapter(
    provider: string,
    nonprofitId: string,
    supabase: SupabaseClient,
    dynamicSpec?: Readonly<ConnectorSpec> | null,
  ): ConnectorAdapter {
    switch (provider.toLowerCase()) {
      case 'bloomerang':
        return new BloomerangAdapter(provider, nonprofitId, supabase);
      case 'salesforce':
        return new SalesforceAdapter(provider, nonprofitId, supabase);
      case 'lgl':
      case 'littlegreenlight':
        return new LGLAdapter(provider, nonprofitId, supabase);
      case 'quickbooks':
        return new QuickBooksAdapter(provider, nonprofitId, supabase);
      case 'plaid':
        return new PlaidAdapter(provider, nonprofitId, supabase);
      case 'donorperfect':
        return new DonorPerfectAdapter(provider, nonprofitId, supabase);
      case 'hubspot':
        return new HubSpotAdapter(provider, nonprofitId, supabase);
      case 'mailchimp':
        return new MailchimpAdapter(provider, nonprofitId, supabase);
      case 'blackbaud':
        return new BlackbaudAdapter(provider, nonprofitId, supabase);
      case 'financialedge':
      case 'financial_edge':
      case 'fenxt':
        return new FinancialEdgeAdapter(provider, nonprofitId, supabase);
      case 'neoncrm':
      case 'neon':
        return new NeonAdapter(provider, nonprofitId, supabase);
      case 'kindful':
        return new KindfulAdapter(provider, nonprofitId, supabase);
      case 'monday':
      case 'monday.com':
        return new MondayAdapter('monday', nonprofitId, supabase);
      default: {
        // THE SEAM. Thirteen cases above, each a hand-written adapter, and every
        // new connector used to cost a fourteenth. A slug the switch does not
        // know is now looked up in the spec registry, and a spec carrying a
        // baseUrl and an auth block is executed by `SpecDrivenAdapter` with no
        // provider-specific code at all.
        //
        // The cases stay. They are not dead weight: each one still owns write-out,
        // OAuth, or a mapper the spec path has no equivalent for yet, and moving
        // a shipped provider onto this path is its own cell with its own fixture,
        // never a side effect of adding the fallback.
        const builtinFallback =
          provider.trim().toLowerCase() === 'givebutter'
            ? null
            : getBuiltinDynamicConnectorSpec(provider);
        const spec = dynamicSpec ?? specFor(provider) ?? builtinFallback ?? undefined;
        if (spec?.transport === 'browser_login') {
          let domain: string | undefined;
          if (spec.baseUrl) {
            try {
              domain = new URL(spec.baseUrl).hostname.toLowerCase();
            } catch {
              domain = undefined;
            }
          }
          return new VaultBrowserAdapter(provider, nonprofitId, supabase, {
            domain,
            providerName: spec.name,
          });
        }
        if (spec?.baseUrl && spec.auth && spec.transport === 'rest_api_key') {
          if (dynamicSpec || builtinFallback) {
            assertAllowedConnectorBaseUrl(spec.baseUrl);
          }
          return new SpecDrivenAdapter(spec, provider, nonprofitId, supabase);
        }
        if (!spec) {
          const browserEntry = findBrowserLoginCatalogEntry(provider);
          if (browserEntry) {
            return new VaultBrowserAdapter(browserEntry.providerKey, nonprofitId, supabase, {
              domain: browserEntry.domain,
              providerName: browserEntry.providerName,
            });
          }
        }
        // Unchanged for an unknown slug, and for a spec that describes a
        // connector this runtime cannot reach: a spec with no auth block is not
        // executable, and returning an adapter that fails on first use would move
        // the error away from the thing that is actually wrong.
        throw new Error(`Unsupported provider: ${provider}`);
      }
    }
  }

  /**
   * Resolves a provider adapter from the static registry first, then falls back
   * to the organization's human-confirmed dynamic spec in `integration_connectors.settings`.
   * If the org explicitly connected this provider via `browser_login`, returns
   * `VaultBrowserAdapter` so credential vault and browser-task syncs stay aligned.
   */
  static async resolveAdapter(
    provider: string,
    nonprofitId: string,
    supabase: SupabaseClient,
  ): Promise<ConnectorAdapter> {
    const normalized = normalizeProviderKey(provider);
    if (normalized && nonprofitId && typeof supabase?.from === 'function') {
      const existing = await getIntegrationConnector(supabase, nonprofitId, normalized).catch(
        () => null,
      );
      if (existing && typeof existing === 'object') {
        const rec = existing as Record<string, unknown>;
        const settings =
          rec.settings && typeof rec.settings === 'object'
            ? (rec.settings as Record<string, unknown>)
            : null;
        if (rec.auth_type === 'browser_login' || settings?.auth_method === 'browser_login') {
          const domain = typeof settings?.domain === 'string' ? settings.domain : undefined;
          return new VaultBrowserAdapter(normalized, nonprofitId, supabase, { domain });
        }
      }
    }
    try {
      return AdapterFactory.getAdapter(provider, nonprofitId, supabase);
    } catch (initialError) {
      const dynamicSpec =
        (await loadDynamicConnectorSpec(supabase, nonprofitId, provider).catch(() => null)) ??
        getBuiltinDynamicConnectorSpec(provider);
      if (dynamicSpec) {
        return AdapterFactory.getAdapter(provider, nonprofitId, supabase, dynamicSpec);
      }
      throw initialError;
    }
  }
}
