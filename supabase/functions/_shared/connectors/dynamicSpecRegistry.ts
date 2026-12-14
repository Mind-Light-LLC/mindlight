/**
 * Dynamic ConnectorSpec registry and SSRF domain guard.
 *
 * Allows a model-synthesized or org-configured `ConnectorSpec` to be persisted
 * on the organization's `integration_connectors.settings` row and executed by
 * `SpecDrivenAdapter`, subject to three non-negotiable invariants:
 *   1. Deterministic validation via `defineConnector` (every canonical field
 *      mapped, transformed by a registered name, or explained in `unmapped`).
 *   2. Strict HTTPS vendor host allowlist (`assertAllowedConnectorBaseUrl`) so
 *      a prompt-injected or hallucinated `baseUrl` can never send an org's API
 *      key to an attacker host, loopback address, or cloud metadata IP.
 *   3. Human confirmation provenance (`dynamic_spec_confirmed === true` and
 *      `dynamic_spec_confirmed_by` user ID) before a dynamic spec can be saved
 *      or loaded for execution.
 *
 * No `any`. No em dashes.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { ensureIntegrationConnector, getIntegrationConnector } from '../connectorPlatform.ts';
import { normalizeProviderKey } from '../connectorGovernance.ts';
import { defineConnector } from './defineConnector.ts';
import { ADDITIONAL_BUILTIN_SPECS } from './builtinDynamicSpecs.ts';
import { SPEC_REGISTRY } from './specs/index.ts';
import type { ConnectorSpec } from './types.ts';

/**
 * Approved HTTPS vendor domain suffixes from the 99-connector nonprofit catalog.
 * Subdomains of an entry (for example `api.givebutter.com` matching
 * `givebutter.com`) are permitted over HTTPS on default port 443.
 */
export const ALLOWED_CONNECTOR_HOST_SUFFIXES: readonly string[] = Object.freeze(
  [
    'bloomerang.co donorperfect.net littlegreenlight.com neoncrm.com z2systems.com kindful.com',
    'blackbaud.com salesforce.com force.com hubapi.com intuit.com stripe.com plaid.com mailchimp.com',
    'givebutter.com donorbox.org zeffy.com virtuoussoftware.com keela.co everyaction.com bonterratech.com',
    'salsalabs.org wildapricot.org eventbriteapi.com planningcenteronline.com squareup.com',
    'constantcontact.com brevo.com mailerlite.com instrumentl.com submittable.com aside.com foundant.com',
    'onecause.com volunteerhub.com betterimpact.com socialsolutions.com charitytracker.net',
    'oasisinsight.net classy.org aplos.com gusto.com airtable.com googleapis.com graph.microsoft.com',
    'ramp.com brexapis.com jotform.com monday.com',
  ]
    .join(' ')
    .split(/\s+/),
);

const IPV4_LITERAL_RE = /^\d{1,3}(\.\d{1,3}){3}$/;

function kv(pairs: string): Record<string, string> {
  return Object.fromEntries(
    pairs
      .trim()
      .split(/\s+/)
      .map((entry) => entry.split(':') as [string, string]),
  );
}

function isPrivateOrForbiddenHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.includes(':') ||
    IPV4_LITERAL_RE.test(lower)
  );
}

function hostMatchesSuffix(hostname: string, suffix: string): boolean {
  const host = hostname.toLowerCase();
  const target = suffix.toLowerCase().replace(/^\.+/, '');
  return host === target || host.endsWith(`.${target}`);
}

function staticRegistryHosts(): string[] {
  const hosts: string[] = [];
  for (const spec of Object.values(SPEC_REGISTRY)) {
    if (!spec.baseUrl) continue;
    try {
      const parsed = new URL(spec.baseUrl);
      if (parsed.hostname) hosts.push(parsed.hostname.toLowerCase());
    } catch {
      // Ignore unparseable static baseUrls; defineConnector tests cover static specs.
    }
  }
  return hosts;
}

/**
 * Verify that `baseUrl` is a clean HTTPS URL pointing to an allowlisted vendor
 * host with no embedded credentials, query string, or non-standard port.
 */
export function assertAllowedConnectorBaseUrl(
  baseUrl: string,
  extraAllowedHosts: readonly string[] = [],
): URL {
  if (typeof baseUrl !== 'string' || !baseUrl.trim()) {
    throw new Error('Connector baseUrl must be a non-empty HTTPS URL');
  }
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new Error(`Connector baseUrl is not a valid URL: ${baseUrl}`);
  }
  if (parsed.protocol !== 'https:') {
    throw new Error(`Connector baseUrl must use https: (got ${parsed.protocol})`);
  }
  if (parsed.username || parsed.password) {
    throw new Error('Connector baseUrl must not embed credentials');
  }
  if (parsed.port && parsed.port !== '443') {
    throw new Error(`Connector baseUrl must use standard port 443 (got ${parsed.port})`);
  }
  if (parsed.search || parsed.hash) {
    throw new Error('Connector baseUrl must not include query parameters or fragments');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || isPrivateOrForbiddenHost(hostname)) {
    throw new Error(`Connector baseUrl host is forbidden: ${hostname || '(empty)'}`);
  }
  const allowed = [
    ...ALLOWED_CONNECTOR_HOST_SUFFIXES,
    ...staticRegistryHosts(),
    ...extraAllowedHosts,
  ];
  if (!allowed.some((suffix) => hostMatchesSuffix(hostname, suffix))) {
    throw new Error(
      `Connector baseUrl host '${hostname}' is not on the approved nonprofit vendor allowlist`,
    );
  }
  return parsed;
}

export interface ValidateDynamicSpecOptions {
  extraAllowedHosts?: readonly string[];
}

/**
 * Run `defineConnector` completeness checks AND the SSRF domain guard on a
 * candidate spec object.
 */
export function validateDynamicConnectorSpec(
  candidate: unknown,
  options: ValidateDynamicSpecOptions = {},
): Readonly<ConnectorSpec> {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    throw new Error('Candidate connector spec must be a JSON object');
  }
  const validated = defineConnector(candidate as ConnectorSpec);
  if (validated.transport !== 'rest_api_key' && validated.transport !== 'rest_oauth') {
    throw new Error(
      `Dynamic connector spec '${validated.slug}' must use rest_api_key or rest_oauth transport`,
    );
  }
  if (!validated.baseUrl || !validated.auth) {
    throw new Error(
      `Dynamic connector spec '${validated.slug}' must declare both baseUrl and auth`,
    );
  }
  assertAllowedConnectorBaseUrl(validated.baseUrl, options.extraAllowedHosts);
  return validated;
}

export interface ConfirmedDynamicSpecEnvelope {
  spec: Readonly<ConnectorSpec>;
  confirmedBy: string;
  confirmedAt: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Extract and re-validate a human-confirmed dynamic spec from a connector row's
 * `settings` column. Returns null if no dynamic spec is present or if human
 * confirmation metadata is missing.
 */
export function extractDynamicSpecFromSettings(
  settings: unknown,
  options: ValidateDynamicSpecOptions = {},
): ConfirmedDynamicSpecEnvelope | null {
  if (!isRecord(settings)) return null;
  if (settings.dynamic_spec_confirmed !== true) return null;
  const confirmedBy =
    typeof settings.dynamic_spec_confirmed_by === 'string'
      ? settings.dynamic_spec_confirmed_by.trim()
      : '';
  const confirmedAt =
    typeof settings.dynamic_spec_confirmed_at === 'string'
      ? settings.dynamic_spec_confirmed_at.trim()
      : '';
  if (!confirmedBy || !confirmedAt || !isRecord(settings.dynamic_spec)) {
    return null;
  }
  const spec = validateDynamicConnectorSpec(settings.dynamic_spec, options);
  return { spec, confirmedBy, confirmedAt };
}

/**
 * Load a validated, human-confirmed dynamic `ConnectorSpec` for `(nonprofitId, provider)`.
 */
export async function loadDynamicConnectorSpec(
  supabase: Pick<SupabaseClient, 'from'>,
  nonprofitId: string,
  provider: string,
  options: ValidateDynamicSpecOptions = {},
): Promise<Readonly<ConnectorSpec> | null> {
  const normalized = normalizeProviderKey(provider);
  if (!nonprofitId || !normalized) return null;
  const row = await getIntegrationConnector(supabase, nonprofitId, normalized);
  if (!row || !isRecord(row)) return null;
  const envelope = extractDynamicSpecFromSettings(row.settings, options);
  return envelope ? envelope.spec : null;
}

export interface SaveDynamicSpecInput {
  nonprofitId: string;
  provider: string;
  spec: ConnectorSpec;
  confirmedByUserId: string;
  confirmedAt?: string;
  extraAllowedHosts?: readonly string[];
}

/**
 * Persist a human-confirmed dynamic `ConnectorSpec` into the organization's
 * `integration_connectors.settings` column.
 */
export async function saveDynamicConnectorSpec(
  supabase: Pick<SupabaseClient, 'from'>,
  input: SaveDynamicSpecInput,
): Promise<{ connectorId: string; spec: Readonly<ConnectorSpec> }> {
  const nonprofitId = input.nonprofitId.trim();
  const provider = normalizeProviderKey(input.provider);
  const confirmedBy = input.confirmedByUserId.trim();
  if (!nonprofitId || !provider) {
    throw new Error('nonprofitId and provider are required to save a dynamic connector spec');
  }
  if (!confirmedBy) {
    throw new Error(
      'confirmedByUserId is required: AI-derived connector specs require explicit human confirmation',
    );
  }
  const validated = validateDynamicConnectorSpec(input.spec, {
    extraAllowedHosts: input.extraAllowedHosts,
  });
  if (normalizeProviderKey(validated.slug) !== provider) {
    throw new Error(`Dynamic spec slug '${validated.slug}' does not match provider '${provider}'`);
  }

  const existing = await getIntegrationConnector(supabase, nonprofitId, provider);
  const priorSettings = isRecord(existing?.settings) ? existing.settings : {};
  const confirmedAt = input.confirmedAt ?? new Date().toISOString();

  const updated = await ensureIntegrationConnector(supabase, {
    nonprofitId,
    provider,
    category: 'crm',
    authType: validated.transport === 'rest_oauth' ? 'oauth' : 'api_key',
    status: existing?.status ?? 'draft',
    settings: {
      ...priorSettings,
      dynamic_spec: validated,
      dynamic_spec_confirmed: true,
      dynamic_spec_confirmed_by: confirmedBy,
      dynamic_spec_confirmed_at: confirmedAt,
      dynamic_spec_provenance: 'model_synthesized_human_confirmed',
    },
  });

  return { connectorId: String(updated.id), spec: validated };
}

/**
 * Built-in validated dynamic `ConnectorSpec` for Givebutter REST API v1
 * (`https://api.givebutter.com/v1`). Kept in the dynamic spec registry so
 * `SPEC_REGISTRY` in `specs/index.ts` retains its fixed static-connector count
 * while iMessage and web connector flows can confirm and execute Givebutter
 * immediately.
 */
const PAGE_50 = { style: 'page' as const, param: 'page', sizeParam: 'limit', size: 50 };
const ZEFFY_CURSOR_50 = {
  style: 'cursor' as const,
  param: 'cursor',
  cursorPath: 'next_cursor',
  sizeParam: 'limit',
  size: 50,
};
const CONSTITUENT_TRANSFORMS = kv(
  'email:normalizeEmail tags:toStringArray source_updated_at:isoTimestamp',
);
const GIFT_TRANSFORMS = kv(
  'amount:parseAmount deductible_amount:parseAmount deposited_amount:parseAmount created_at:isoTimestamp received_date:isoTimestamp source_updated_at:isoTimestamp',
);

export const GIVEBUTTER_CONNECTOR_SPEC: Readonly<ConnectorSpec> = validateDynamicConnectorSpec({
  slug: 'givebutter',
  name: 'Givebutter',
  vendor: 'Givebutter',
  transport: 'rest_api_key',
  baseUrl: 'https://api.givebutter.com/v1',
  auth: { style: 'bearer', from: 'apiKey' },
  credentials: ['GIVEBUTTER_API_KEY'],
  endpoints: {
    contacts: { path: 'contacts', page: PAGE_50, itemsPath: 'data', since: 'updated_since' },
    transactions: {
      path: 'transactions',
      page: PAGE_50,
      itemsPath: 'data',
      since: 'updated_since',
    },
  },
  entities: {
    constituent: {
      from: 'contacts',
      map: kv(
        'external_id:id entity_type:type first_name:first_name last_name:last_name name:full_name|name email:primary_email|email phone:primary_phone|phone org_name:company|org_name address_line1:address.address_1|address.line1|address_1 address_city:address.city|city address_state:address.state|state address_zip:address.zipcode|address.postal_code|zipcode tags:tags source_updated_at:updated_at|created_at',
      ),
      transforms: CONSTITUENT_TRANSFORMS,
      unmapped: { notes_summary: 'Givebutter contact list endpoint omits long-form donor notes' },
    },
    gift: {
      from: 'transactions',
      map: kv(
        'external_id:id|number amount:amount created_at:transacted_at|created_at received_date:transacted_at|created_at currency:currency status:status campaign:campaign.title|campaign.name|campaign_title|campaign_name|campaign.code|campaign_code|campaign_id appeal:giving_space.title|giving_space.name|giving_space|appeal fund:fund.name|fund_name|fund_code|fund payment_method:method|payment_method deductible_amount:deductible|deductible_amount deposited_amount:payout|net_amount source_updated_at:updated_at|transacted_at recurring_series_id:plan_id|recurring_plan_id constituent_external_id:contact_id|contact.id',
      ),
      transforms: { ...GIFT_TRANSFORMS, campaign: 'campaignLabel' },
      unmapped: {},
    },
  },
});

export const ZEFFY_CONNECTOR_SPEC: Readonly<ConnectorSpec> = validateDynamicConnectorSpec({
  slug: 'zeffy',
  name: 'Zeffy',
  vendor: 'Zeffy',
  transport: 'rest_api_key',
  baseUrl: 'https://api.zeffy.com/api/v1',
  auth: { style: 'bearer', from: 'apiKey' },
  credentials: ['ZEFFY_API_KEY'],
  endpoints: {
    contacts: {
      path: 'contacts',
      page: ZEFFY_CURSOR_50,
      itemsPath: 'data',
      since: 'updated_after',
    },
    payments: {
      path: 'payments',
      page: ZEFFY_CURSOR_50,
      itemsPath: 'data',
      since: 'created_after',
    },
  },
  entities: {
    constituent: {
      from: 'contacts',
      map: kv(
        'external_id:id entity_type:type first_name:first_name last_name:last_name name:full_name email:email phone:phone org_name:organization_name address_line1:address.line1 address_city:address.city address_state:address.state address_zip:address.postal_code tags:tags source_updated_at:updated_at',
      ),
      transforms: CONSTITUENT_TRANSFORMS,
      unmapped: { notes_summary: 'Zeffy contact directory omits free-text donor notes' },
    },
    gift: {
      from: 'payments',
      map: kv(
        'external_id:id amount:amount created_at:created_at received_date:created_at currency:currency status:status campaign:campaign_title appeal:form_title payment_method:payment_method deductible_amount:eligible_amount deposited_amount:net_amount source_updated_at:updated_at recurring_series_id:subscription_id constituent_external_id:contact_id',
      ),
      transforms: GIFT_TRANSFORMS,
      unmapped: {
        fund: 'Zeffy payments carry campaign and form titles rather than accounting fund codes',
      },
    },
  },
});

export const SUBMITTABLE_CONNECTOR_SPEC: Readonly<ConnectorSpec> = validateDynamicConnectorSpec({
  slug: 'submittable',
  name: 'Submittable',
  vendor: 'Submittable',
  transport: 'rest_api_key',
  baseUrl: 'https://submittable-api.submittable.com',
  auth: { style: 'basic', user: 'apiUser', pass: 'apiKey' },
  credentials: ['SUBMITTABLE_API_KEY'],
  endpoints: {
    submissions: {
      path: 'v4/submissions',
      page: {
        style: 'cursor',
        param: 'continuationToken',
        cursorPath: 'continuationToken',
        sizeParam: 'limit',
        size: 50,
      },
      itemsPath: 'items',
      since: 'updatedSince',
    },
  },
  entities: {
    grant_application: {
      from: 'submissions',
      map: kv(
        'external_id:submissionId funder_name:projectTitle opportunity_external_id:projectId opportunity_title:projectTitle status:submissionStatus amount_requested:requestedAmount amount_awarded:awardedAmount submitted_at:dateSubmitted decided_at:dateDecided deadline:followUpDueDate source_updated_at:lastUpdated',
      ),
      transforms: kv(
        'amount_requested:parseAmount amount_awarded:parseAmount submitted_at:isoTimestamp decided_at:isoTimestamp deadline:isoTimestamp source_updated_at:isoTimestamp',
      ),
      unmapped: {
        program_external_id:
          'Submittable submissions link to Submittable projects rather than internal program IDs',
        currency: 'Submittable v4 submission summaries omit ISO currency codes on award totals',
        period_start:
          'Submittable v4 submission list payloads omit grant performance period start dates',
        period_end:
          'Submittable v4 submission list payloads omit grant performance period end dates',
        deleted_at:
          'Submittable v4 omits soft-delete timestamps on active submission list responses',
      },
    },
  },
});

export const GIVEBUTTER_CRM_SPEC: Readonly<ConnectorSpec> = validateDynamicConnectorSpec({
  ...GIVEBUTTER_CONNECTOR_SPEC,
  slug: 'givebutter_crm',
  name: 'Givebutter CRM',
  vendor: 'Givebutter CRM',
});
for (const spec of Object.values(ADDITIONAL_BUILTIN_SPECS)) {
  if (spec.baseUrl) assertAllowedConnectorBaseUrl(spec.baseUrl);
}

export const BUILTIN_DYNAMIC_CONNECTOR_SPECS: Readonly<Record<string, Readonly<ConnectorSpec>>> =
  Object.freeze({
    givebutter: GIVEBUTTER_CONNECTOR_SPEC,
    givebutter_crm: GIVEBUTTER_CRM_SPEC,
    'givebutter-crm': GIVEBUTTER_CRM_SPEC,
    zeffy: ZEFFY_CONNECTOR_SPEC,
    submittable: SUBMITTABLE_CONNECTOR_SPEC,
    ...ADDITIONAL_BUILTIN_SPECS,
  });

export function getBuiltinDynamicConnectorSpec(provider: string): Readonly<ConnectorSpec> | null {
  const raw = String(provider || '')
    .trim()
    .toLowerCase();
  if (BUILTIN_DYNAMIC_CONNECTOR_SPECS[raw]) return BUILTIN_DYNAMIC_CONNECTOR_SPECS[raw];
  const key = normalizeProviderKey(provider);
  return BUILTIN_DYNAMIC_CONNECTOR_SPECS[key] ?? null;
}
