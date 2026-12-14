/**
 * The connector registry: which providers exist, what each one can do, and the
 * canonical shape their records normalize into.
 *
 * Split out of connectorGovernance.ts when Financial Edge NXT was registered and
 * the file crossed the 400-line hard cap. The seam is data versus logic: this
 * module is a static description of the provider surface with no behavior, while
 * connectorGovernance.ts holds the field matching, reconciliation, drift and
 * certification logic that reads it.
 *
 * connectorGovernance.ts re-exports everything here, so no import site changed.
 */
export const DEFAULT_MAPPING_VERSION = 'canonical-v1';

// The canonical shape lives in its own module; re-exported so no import moved.
export { CANONICAL_SCHEMA_SPEC } from './connectorCanonicalSchema.ts';

export type ConnectorCategory = 'crm' | 'financial' | 'marketing' | 'impact';
export type AuthType = 'oauth' | 'api_key' | 'manual' | 'manual_or_oauth' | 'none';

export interface ProviderDefinition {
  category: ConnectorCategory;
  authType: AuthType;
  primaryEligible: boolean;
  capabilities: string[];
  sourceObjects: string[];
  /**
   * Canonical write operations this provider can push OUT (see
   * `connectorWriteContract.ts`). Absent means read-only, which is the honest
   * default and the state of ten of the thirteen providers below.
   *
   * An entry here is a claim that `adapters/mappers/writeMappers.ts` builds the
   * request AND the adapter implements `writeRecord`. Declaring one without both
   * makes the write refuse with `write_not_implemented` rather than fail
   * mid-flight, but it is still a lie in a registry and the tests assert against
   * it.
   */
  writeOperations?: string[];
}

export const PROVIDER_DEFINITIONS: Record<string, ProviderDefinition> = {
  salesforce: {
    category: 'crm',
    authType: 'oauth',
    primaryEligible: true,
    capabilities: ['connect', 'discover_schema', 'full_sync', 'incremental_sync', 'reconcile'],
    sourceObjects: ['Contact', 'Account', 'Opportunity', 'Campaign'],
    writeOperations: ['create_constituent', 'create_opportunity'],
  },
  littlegreenlight: {
    category: 'crm',
    authType: 'api_key',
    primaryEligible: true,
    capabilities: ['connect', 'discover_schema', 'full_sync', 'incremental_sync', 'reconcile'],
    sourceObjects: ['constituents', 'gifts', 'campaigns', 'appeals', 'funds'],
  },
  quickbooks: {
    category: 'financial',
    authType: 'oauth',
    primaryEligible: false,
    capabilities: ['connect', 'discover_schema', 'full_sync', 'incremental_sync', 'reconcile'],
    sourceObjects: ['Account', 'Purchase', 'Bill', 'Invoice', 'Payment', 'Deposit', 'JournalEntry'],
    writeOperations: ['create_bill'],
  },
  stripe: {
    category: 'financial',
    authType: 'oauth',
    primaryEligible: false,
    capabilities: ['connect', 'incremental_sync', 'reconcile'],
    sourceObjects: ['charge', 'payment_intent', 'customer'],
  },
  donorperfect: {
    category: 'crm',
    authType: 'manual_or_oauth',
    primaryEligible: true,
    capabilities: ['discover_schema', 'full_sync', 'incremental_sync', 'reconcile'],
    sourceObjects: ['Donor', 'Gift', 'Campaign'],
  },
  hubspot: {
    category: 'crm',
    authType: 'oauth',
    primaryEligible: false,
    capabilities: ['discover_schema', 'full_sync', 'incremental_sync', 'reconcile'],
    sourceObjects: ['contact', 'company', 'deal', 'campaign'],
  },
  blackbaud: {
    category: 'crm',
    authType: 'oauth',
    primaryEligible: true,
    capabilities: ['discover_schema', 'full_sync', 'incremental_sync', 'reconcile'],
    sourceObjects: ['Constituent', 'Gift', 'Fund', 'Campaign'],
  },
  financialedge: {
    category: 'financial',
    authType: 'oauth',
    primaryEligible: false,
    capabilities: ['connect', 'discover_schema', 'full_sync', 'incremental_sync', 'reconcile'],
    sourceObjects: ['Account', 'AccountCode', 'AccountStructure', 'TransactionDistribution'],
  },
  bloomerang: {
    category: 'crm',
    authType: 'oauth',
    primaryEligible: true,
    capabilities: ['discover_schema', 'full_sync', 'incremental_sync', 'reconcile'],
    sourceObjects: ['Constituent', 'Transaction', 'Campaign'],
    writeOperations: ['create_constituent', 'record_gift'],
  },
  neoncrm: {
    category: 'crm',
    authType: 'oauth',
    primaryEligible: true,
    capabilities: ['discover_schema', 'full_sync', 'incremental_sync', 'reconcile'],
    sourceObjects: ['Account', 'Donation', 'Campaign'],
  },
  kindful: {
    category: 'crm',
    authType: 'oauth',
    primaryEligible: true,
    capabilities: ['discover_schema', 'full_sync', 'incremental_sync', 'reconcile'],
    sourceObjects: ['person', 'transaction', 'campaign'],
  },
  mailchimp: {
    category: 'crm',
    authType: 'oauth',
    primaryEligible: false,
    capabilities: ['discover_schema', 'incremental_sync', 'reconcile'],
    sourceObjects: ['audience', 'member', 'campaign'],
  },
  plaid: {
    category: 'financial',
    authType: 'oauth',
    primaryEligible: false,
    capabilities: ['connect', 'incremental_sync', 'reconcile'],
    sourceObjects: ['account', 'transaction'],
  },
};

export const PROVIDER_ALIASES: Record<string, string> = {
  littlegreenlight: 'littlegreenlight',
  little_green_light: 'littlegreenlight',
  lgl: 'littlegreenlight',
  sf: 'salesforce',
  qbo: 'quickbooks',
  qb: 'quickbooks',
  financial_edge: 'financialedge',
  fenxt: 'financialedge',
  financialedgenxt: 'financialedge',
};
