/**
 * Universal 99-connector Phil read bridge (`read_connected_source`).
 *
 * Keeps Phil minimal (Rule K9 in `docs/product/CONNECTOR_PROGRAM.md`): instead
 * of generating 99 per-vendor read tools, one universal workspace capability
 * reads any connected catalog source (API sync, OAuth, export-and-drop CSV/XLSX
 * intake, or provider-tagged workspace files) directly from local Postgres
 * canonical tables with exact provider provenance and zero vendor HTTP calls.
 *
 * Strict Deno TS. No `any`. No em dashes.
 */

import { canonicalProvider, resolveConnectorConnection } from './connectorConnections.ts';
import { clampLimit, toNumber } from './helpers.ts';
import {
  CONNECTED_SOURCE_ENTITIES,
  FOOD_INVENTORY_PROVIDERS,
  queryConnectedSourceRows,
  type ConnectedSourceEntity,
  type SourceRow,
} from './readConnectedSourceQueries.ts';
import type { Capability, CapabilityHandler } from './types.ts';

export { CONNECTED_SOURCE_ENTITIES, type ConnectedSourceEntity };

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

export const INVENTORY_PROVIDERS: ReadonlySet<string> = FOOD_INVENTORY_PROVIDERS;

const FINANCE_PROVIDERS: ReadonlySet<string> = new Set(
  'quickbooks,plaid,stripe,financialedge,ramp,brex,xero,netsuite,sageintacct,billcom,bill,expensify,divvy,square,paypal,adp,gusto,paylocity,rippling'.split(
    ',',
  ),
);
const GRANT_PROVIDERS: ReadonlySet<string> = new Set(
  'submittable,instrumentl,foundant,fluxx,candid,monday,airtable,asana,trello,smartsheet'.split(
    ',',
  ),
);
const DOCUMENT_PROVIDERS: ReadonlySet<string> = new Set(
  'googledrive,google_workspace,dropbox,boxcom,sharepoint,zoom,granola,otter,fathom,fireflies,slack,teams'.split(
    ',',
  ),
);
const PROGRAM_PROVIDERS: ReadonlySet<string> = new Set(
  'clarityhmis,hmis,apricot,eto,caseworthy,charitytracker,uniteus,findhelp,penelope,link2feed,primarius,ceres,pantrysoft,oasisinsight,mealconnect,servtracker,plentiful'.split(
    ',',
  ),
);

const EXTRA_LABELS: Readonly<Record<string, string>> = {
  quickbooks: 'QuickBooks',
  plaid: 'Bank (Plaid)',
  littlegreenlight: 'Little Green Light',
  donorperfect: 'DonorPerfect',
  neoncrm: 'Neon CRM',
  financialedge: 'Financial Edge',
  google_workspace: 'Google Workspace',
  googledrive: 'Google Drive',
  sharepoint: 'SharePoint',
  boxcom: 'Box',
  givebutter: 'Givebutter',
  donorbox: 'Donorbox',
  mailerlite: 'MailerLite',
  paybee: 'PayBee',
  keela: 'Keela',
  submittable: 'Submittable',
  mealconnect: 'MealConnect',
  link2feed: 'Link2Feed',
  oasisinsight: 'Oasis Insight',
  pantrysoft: 'PantrySoft',
};

function providerLabel(slug: string): string {
  if (EXTRA_LABELS[slug]) return EXTRA_LABELS[slug];
  return slug
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function defaultEntityForProvider(slug: string): ConnectedSourceEntity {
  if (FINANCE_PROVIDERS.has(slug)) return 'transaction';
  if (GRANT_PROVIDERS.has(slug)) return 'grant_application';
  if (DOCUMENT_PROVIDERS.has(slug)) return 'document';
  if (INVENTORY_PROVIDERS.has(slug)) return 'inventory';
  if (PROGRAM_PROVIDERS.has(slug)) return 'service_delivery';
  return 'gift';
}

function sumRecordAmounts(rows: readonly SourceRow[]): number | null {
  let hasAmount = false;
  let sum = 0;
  for (const r of rows) {
    const raw =
      r.amount ?? r.total_value ?? r.amount_awarded ?? r.amount_requested ?? r.actual_revenue;
    if (typeof raw === 'number' || (typeof raw === 'string' && raw.trim() !== '')) {
      const n = toNumber(raw, Number.NaN);
      if (Number.isFinite(n)) {
        hasAmount = true;
        sum += n;
      }
    }
  }
  return hasAmount ? Math.round(sum * 100) / 100 : null;
}

function sumRecordQuantities(rows: readonly SourceRow[]): number | null {
  let hasQuantity = false;
  let sum = 0;
  for (const r of rows) {
    const raw = r.quantity;
    if (typeof raw === 'number' || (typeof raw === 'string' && raw.trim() !== '')) {
      const n = toNumber(raw, Number.NaN);
      if (Number.isFinite(n)) {
        hasQuantity = true;
        sum += n;
      }
    }
  }
  return hasQuantity ? Math.round(sum * 100) / 100 : null;
}

const readConnectedSourceHandler: CapabilityHandler = async (args, ctx) => {
  const nonprofitId = ctx.nonprofitId;
  if (!nonprofitId) return { ok: false, error: 'No organization in context' };
  const rawProvider = typeof args.provider === 'string' ? args.provider.trim() : '';
  if (!rawProvider) return { ok: false, error: 'provider is required' };

  const slug = canonicalProvider(rawProvider);
  const label = providerLabel(slug);
  const explicitEntity =
    typeof args.entity === 'string' &&
    (CONNECTED_SOURCE_ENTITIES as readonly string[]).includes(args.entity)
      ? (args.entity as ConnectedSourceEntity)
      : null;
  let entity: ConnectedSourceEntity = explicitEntity ?? defaultEntityForProvider(slug);
  const limit = clampLimit(args.limit, 1, MAX_LIMIT, DEFAULT_LIMIT);
  const asOf = new Date().toISOString();

  const conn = await resolveConnectorConnection(ctx.db, nonprofitId, slug);
  const canCheckLocalWithoutOAuth =
    entity === 'document' ||
    entity === 'inventory' ||
    (INVENTORY_PROVIDERS.has(slug) && entity === 'constituent');
  if (!conn.connected && !canCheckLocalWithoutOAuth) {
    return {
      ok: true,
      data: {
        provider: slug,
        label,
        entity,
        connected: false,
        lastSyncedAt: null,
        records: [],
        returned: 0,
        totalAmount: null,
        note: conn.unreadable
          ? `${label} connection status could not be read for this organization, so no records are shown.`
          : `${label} is not connected for this organization yet, so no ${entity} records have been synced.`,
      },
      provenance: { source: conn.sources.join(', ') || 'integration_connectors', asOf },
    };
  }

  let queried = await queryConnectedSourceRows(
    ctx,
    nonprofitId,
    slug,
    entity,
    conn.connectorIds,
    limit,
  );
  if (!explicitEntity && entity === 'gift' && queried.rows.length === 0 && conn.connected) {
    const fallback = await queryConnectedSourceRows(
      ctx,
      nonprofitId,
      slug,
      'constituent',
      conn.connectorIds,
      limit,
    );
    if (fallback.rows.length > 0) {
      entity = 'constituent';
      queried = fallback;
    }
  }

  if (!conn.connected && queried.rows.length === 0) {
    if (entity === 'document') {
      return {
        ok: true,
        data: {
          provider: slug,
          label,
          entity,
          connected: false,
          lastSyncedAt: null,
          records: [],
          returned: 0,
          totalAmount: null,
          note: `${label} is not connected for this organization yet, and no files tagged with ${label} were found.`,
        },
        provenance: { source: 'workspace_files', asOf },
      };
    }
    return {
      ok: true,
      data: {
        provider: slug,
        label,
        entity,
        connected: false,
        lastSyncedAt: null,
        records: [],
        returned: 0,
        totalAmount: null,
        ...(entity === 'inventory' ? { totalQuantity: null } : {}),
        note: conn.unreadable
          ? `${label} connection status could not be read for this organization, so no records are shown.`
          : `${label} is not connected for this organization yet, so no ${entity} records have been synced.`,
      },
      provenance: { source: conn.sources.join(', ') || 'integration_connectors', asOf },
    };
  }

  if (queried.failed) {
    return { ok: false, error: `Synced ${label} ${entity} records could not be read` };
  }

  let donorSites: string[] | undefined;
  if (entity === 'inventory') {
    const siteSet = new Set<string>();
    for (const r of queried.rows) {
      if (typeof r.donor_site === 'string' && r.donor_site.trim().length > 0) {
        siteSet.add(r.donor_site.trim());
      }
    }
    const orgs = await queryConnectedSourceRows(
      ctx,
      nonprofitId,
      slug,
      'constituent',
      conn.connectorIds,
      limit,
    );
    if (!orgs.failed) {
      for (const o of orgs.rows) {
        const name = typeof o.org_name === 'string' ? o.org_name.trim() : '';
        if (name) siteSet.add(name);
      }
    }
    donorSites = [...siteSet];
  }

  return {
    ok: true,
    data: {
      provider: slug,
      label,
      entity,
      connected: true,
      lastSyncedAt: conn.lastSyncedAt,
      records: queried.rows,
      returned: queried.rows.length,
      limitReached: queried.rows.length >= limit,
      totalAmount: sumRecordAmounts(queried.rows),
      ...(entity === 'inventory'
        ? {
            totalQuantity: sumRecordQuantities(queried.rows),
            donorSites: donorSites ?? [],
            donorSitesCount: (donorSites ?? []).length,
          }
        : {}),
      note:
        queried.rows.length === 0
          ? `${label} is connected, and 0 ${entity} records have synced into Mind Light so far.`
          : `Showing ${queried.rows.length} ${entity} record(s) synced from ${label}, most recent first.`,
    },
    provenance: { source: queried.sourceTable, asOf: conn.lastSyncedAt ?? asOf },
  };
};

export const READ_CONNECTED_SOURCE_CAPABILITY: Capability = {
  name: 'read_connected_source',
  description:
    'Read records synced or imported from ANY specific connected tool across the 99-connector catalog ' +
    '(for example QuickBooks, Plaid, Stripe, Keela, PayBee, Bloomerang, DonorPerfect, Little Green Light, ' +
    'Submittable, MealConnect, Givebutter, Donorbox, Ramp, Brex, Gusto, HMIS, Monday, Airtable, or Google Drive). ' +
    'Always reads local synced Postgres rows attributed to that provider with lastSyncedAt provenance, ' +
    'never calls external vendor APIs live, and returns connected=false with zero rows when disconnected.',
  access: 'read',
  scope: 'workspace',
  domain: 'general',
  input: {
    type: 'object',
    properties: {
      provider: {
        type: 'string',
        description:
          'Connector slug or tool name (call get_integration_status first to see connected provider keys, for example "quickbooks", "keela", "paybee", "plaid", "submittable", "mealconnect", "bloomerang").',
      },
      entity: {
        type: 'string',
        enum: [...CONNECTED_SOURCE_ENTITIES],
        description:
          'Optional record kind to read from that source. When omitted, selects the primary entity for that provider.',
      },
      limit: {
        type: 'integer',
        minimum: 1,
        maximum: MAX_LIMIT,
        description: `Maximum records to return (default ${DEFAULT_LIMIT}, max ${MAX_LIMIT}).`,
      },
    },
    required: ['provider'],
  },
  output: {
    type: 'object',
    description:
      'Provider-attributed records synced from the named source, or an honest disconnected state.',
    fields: {
      provider: { type: 'string' },
      label: { type: 'string' },
      entity: { type: 'string' },
      connected: { type: 'boolean' },
      lastSyncedAt: { type: ['string', 'null'] },
      records: { type: 'array' },
      returned: { type: 'number' },
      totalAmount: { type: ['number', 'null'] },
      totalQuantity: { type: ['number', 'null'] },
      note: { type: 'string' },
    },
  },
  preconditions: { requiredEntities: [], requiresAuth: true },
  handler: readConnectedSourceHandler,
  tags: ['integrations', 'connector', 'provenance'],
};
