/**
 * The connector read bridge: every connector spec becomes a Phil read
 * capability, with no per-provider code.
 *
 * WHY. The connector layer (`_shared/connectors/`) and Phil's tools (this
 * catalog) never met: no file under philV3/ or world-model/ imported a spec. So
 * the one organization with real synced CRM data (4,168 Little Green Light
 * constituents, synced 2026-03-19) could ask Phil about its donors and Phil had
 * no verb that said "this came from your LGL". Registering a spec in
 * `connectors/specs/index.ts` now yields `list_<slug>_records` here, and the
 * read-tool set offers it only to organizations with that connection live.
 *
 * WHAT IT READS. Rows ALREADY SYNCED into Postgres, never the provider. A Phil
 * turn makes no outbound call to a vendor. The canonical entities with a home
 * table are read:
 *   constituent       -> crm_contacts
 *   gift              -> donations
 *   service_delivery  -> service_events
 *   service_episode   -> program_enrollments
 *   grant_application -> nonprofit_grants
 * An entity with no home table (Salesforce's fundraising_dimension, say) is
 * listed as not readable rather than guessed at, and a spec that declares
 * `noCanonicalEntities` (the bank and ledger feeds) yields no capability: its
 * rows are ledger lines, and `list_recent_transactions` already reads them.
 *
 * WHICH ROWS ARE THE PROVIDER'S. Three attribution paths, all org-scoped:
 *   1. `connector_id` in this org's `integration_connectors` ids for the slug.
 *      Every spec-driven sync stamps it, so a new connector needs nothing here.
 *   2. `source_system` matching the connector slug, for delivery tables
 *      (`service_events`, `program_enrollments`).
 *   3. A legacy per-provider id column, for syncs that predate connector_id.
 *      Production 2026-09-23: all 4,168 LGL rows carry `lgl_constituent_id` and
 *      none carries `connector_id`. The column map is a fact about OUR schema,
 *      not a per-provider feature, and only the four pre-connector providers
 *      appear in it.
 *
 * HONEST EMPTIES. Not connected returns `connected: false` and no records, with
 * a sentence saying so. Connected with nothing synced returns an empty list and
 * the last sync time. Neither is an error and neither invents a row.
 *
 * No `any`. No em dashes.
 */

import type { ConnectorSpec } from '../../connectors/types.ts';
import { SPEC_REGISTRY } from '../../connectors/specs/index.ts';
import { resolveConnectorConnection } from './connectorConnections.ts';
import { clampLimit } from './helpers.ts';
import type {
  Capability,
  CapabilityContext,
  CapabilityHandler,
  SupabaseFilterBuilder,
} from './types.ts';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

/** How one canonical entity is read back out of its home table. */
interface EntityRead {
  table:
    | 'crm_contacts'
    | 'donations'
    | 'service_events'
    | 'program_enrollments'
    | 'nonprofit_grant_applications';
  select: string;
  orderBy: string;
  /** Plural noun for the sentence Phil reads. */
  noun: string;
  /** How synced rows are attributed to the connector on this table. */
  attributionColumn?: 'connector_id' | 'source_system' | 'creation_context' | 'none';
  /** Legacy per-provider id column, for syncs that predate connector_id. */
  legacyColumn: Readonly<Record<string, string>>;
}

/**
 * The canonical entities Phil can read back, and from where. Explicit select
 * lists: `crm_contacts` also holds `donor_ssn_encrypted` and
 * `bank_account_number_encrypted`, and `raw_data` / `data` / `intake` /
 * `extracted_data` are raw provider payloads.
 */
export const CONNECTOR_ENTITY_READS: Readonly<Record<string, EntityRead>> = {
  constituent: {
    table: 'crm_contacts',
    select:
      'id, first_name, last_name, org_name, entity_type, donor_type, total_given, gift_count, first_gift_date, last_gift_date, address_city, address_state, source_updated_at, updated_at',
    orderBy: 'updated_at',
    noun: 'constituents',
    attributionColumn: 'connector_id',
    legacyColumn: {
      littlegreenlight: 'lgl_constituent_id',
      salesforce: 'salesforce_contact_id',
      stripe: 'stripe_customer_id',
      quickbooks: 'quickbooks_customer_id',
    },
  },
  gift: {
    table: 'donations',
    select:
      'id, amount, currency, status, received_date, created_at, donor_name, campaign, fund, appeal, gift_type',
    orderBy: 'created_at',
    noun: 'gifts',
    attributionColumn: 'connector_id',
    legacyColumn: {
      littlegreenlight: 'lgl_gift_id',
      salesforce: 'salesforce_opportunity_id',
      stripe: 'stripe_payment_intent_id',
    },
  },
  service_delivery: {
    table: 'service_events',
    select:
      'id, person_id, program_id, enrollment_id, service_id, service_label, quantity, unit, occurred_at, source_system, updated_at',
    orderBy: 'occurred_at',
    noun: 'service deliveries',
    attributionColumn: 'source_system',
    legacyColumn: {},
  },
  service_episode: {
    table: 'program_enrollments',
    select:
      'id, person_id, program_id, status, stage, enrolled_at, exited_at, exit_reason, source_system, updated_at',
    orderBy: 'enrolled_at',
    noun: 'service episodes',
    attributionColumn: 'source_system',
    legacyColumn: {},
  },
  grant_application: {
    table: 'nonprofit_grant_applications',
    select:
      'id, status, amount_requested, amount_awarded, submitted_date, decision_date, reminder_date, notes, creation_context, updated_at',
    orderBy: 'updated_at',
    noun: 'grant applications',
    attributionColumn: 'creation_context',
    legacyColumn: {},
  },
};

/** The capability name a connector slug yields. */
export function connectorReadCapabilityName(slug: string): string {
  return `list_${slug.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_records`;
}

/** The spec's entities Phil can read back, in declaration order. */
export function readableEntities(spec: Readonly<ConnectorSpec>): string[] {
  return Object.keys(spec.entities).filter((e) => e in CONNECTOR_ENTITY_READS);
}

/** Builder with the null filter the real client has and the minimal type omits. */
type NotFilterable = SupabaseFilterBuilder & {
  not?: (column: string, operator: string, value: unknown) => SupabaseFilterBuilder;
};

type RowsRead = { rows: Record<string, unknown>[]; failed: boolean };

async function runRead(query: SupabaseFilterBuilder): Promise<RowsRead> {
  const { data, error } = await query;
  if (error) return { rows: [], failed: true };
  const rows = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
  return { rows, failed: false };
}

/** Read one entity's synced rows for one provider, all attribution paths merged. */
async function readSyncedRows(
  ctx: CapabilityContext,
  nonprofitId: string,
  slug: string,
  read: EntityRead,
  connectorIds: string[],
  limit: number,
): Promise<RowsRead> {
  const reads: Promise<RowsRead>[] = [];
  const base = () => ctx.db.from(read.table).select(read.select).eq('nonprofit_id', nonprofitId);
  const attribution = read.attributionColumn ?? 'connector_id';

  if (attribution === 'source_system') {
    reads.push(
      runRead(
        base().eq('source_system', slug).order(read.orderBy, { ascending: false }).limit(limit),
      ),
    );
  } else if (attribution === 'creation_context') {
    const raw = await runRead(
      base()
        .order(read.orderBy, { ascending: false })
        .limit(Math.min(limit * 3, 150)),
    );
    const filtered = raw.rows
      .filter((row) => {
        const cc =
          typeof row.creation_context === 'object' && row.creation_context !== null
            ? (row.creation_context as Record<string, unknown>)
            : {};
        const prov = typeof cc.source_provider === 'string' ? cc.source_provider.toLowerCase() : '';
        const cid = typeof cc.source_connector_id === 'string' ? cc.source_connector_id : '';
        return prov === slug || (cid.length > 0 && connectorIds.includes(cid));
      })
      .slice(0, limit)
      .map((row) => {
        const cc =
          typeof row.creation_context === 'object' && row.creation_context !== null
            ? (row.creation_context as Record<string, unknown>)
            : {};
        return {
          id: row.id,
          status: row.status ?? null,
          funder_name: typeof cc.funder_name === 'string' ? cc.funder_name : null,
          opportunity_title: typeof cc.opportunity_title === 'string' ? cc.opportunity_title : null,
          amount_requested: row.amount_requested ?? null,
          amount_awarded: row.amount_awarded ?? null,
          submitted_date: row.submitted_date ?? null,
          decision_date: row.decision_date ?? null,
          deadline: row.reminder_date ?? null,
          updated_at: row.updated_at ?? null,
        };
      });
    return { rows: filtered, failed: raw.failed };
  } else if (attribution === 'none') {
    reads.push(runRead(base().order(read.orderBy, { ascending: false }).limit(limit)));
  } else if (connectorIds.length > 0) {
    reads.push(
      runRead(
        base()
          .in('connector_id', connectorIds)
          .order(read.orderBy, { ascending: false })
          .limit(limit),
      ),
    );
  }
  const legacy = read.legacyColumn[slug];
  if (legacy) {
    const q = base() as NotFilterable;
    if (typeof q.not === 'function') {
      reads.push(
        runRead(q.not(legacy, 'is', null).order(read.orderBy, { ascending: false }).limit(limit)),
      );
    } else {
      reads.push(Promise.resolve({ rows: [], failed: true }));
    }
  }
  const results = await Promise.all(reads);
  const byId = new Map<string, Record<string, unknown>>();
  for (const r of results) {
    for (const row of r.rows) byId.set(String(row.id ?? ''), row);
  }
  const rows = [...byId.values()]
    .sort((a, b) => String(b[read.orderBy] ?? '').localeCompare(String(a[read.orderBy] ?? '')))
    .slice(0, limit);
  return { rows, failed: results.length > 0 && results.every((r) => r.failed) };
}

function buildHandler(spec: Readonly<ConnectorSpec>, entities: string[]): CapabilityHandler {
  return async (args, ctx) => {
    const nonprofitId = ctx.nonprofitId;
    if (!nonprofitId) return { ok: false, error: 'No organization in context' };
    const requested = typeof args.entity === 'string' ? args.entity : entities[0];
    if (!entities.includes(requested)) {
      return { ok: false, error: `Unknown entity for ${spec.name}: ${requested}` };
    }
    const read = CONNECTOR_ENTITY_READS[requested];
    const limit = clampLimit(args.limit, 1, MAX_LIMIT, DEFAULT_LIMIT);
    const conn = await resolveConnectorConnection(ctx.db, nonprofitId, spec.slug);
    const asOf = new Date().toISOString();
    const head = { provider: spec.slug, label: spec.name, entity: requested };

    if (!conn.connected) {
      return {
        ok: true,
        data: {
          ...head,
          connected: false,
          records: [],
          note: conn.unreadable
            ? `${spec.name} connection status could not be read for this organization, so no ${read.noun} are shown. Do not assume any exist.`
            : `${spec.name} is not connected for this organization, so there are no synced ${read.noun} to read.`,
        },
        provenance: { source: conn.sources.join(', ') || 'integration_connectors', asOf },
      };
    }

    const { rows, failed } = await readSyncedRows(
      ctx,
      nonprofitId,
      spec.slug,
      read,
      conn.connectorIds,
      limit,
    );
    if (failed) return { ok: false, error: `Synced ${spec.name} ${read.noun} could not be read` };
    return {
      ok: true,
      data: {
        ...head,
        connected: true,
        lastSyncedAt: conn.lastSyncedAt,
        records: rows,
        returned: rows.length,
        limitReached: rows.length >= limit,
        note:
          rows.length === 0
            ? `${spec.name} is connected but no ${read.noun} have synced into Mind Light yet.`
            : `Showing ${rows.length} ${read.noun} synced from ${spec.name}, most recent first. This is the synced copy, not a live read.`,
      },
      provenance: { source: read.table, asOf: conn.lastSyncedAt ?? asOf },
    };
  };
}

/** One read capability per spec that has at least one readable entity. */
export function buildConnectorReadCapabilities(
  specs: Readonly<Record<string, Readonly<ConnectorSpec>>>,
): Capability[] {
  const out: Capability[] = [];
  for (const spec of Object.values(specs)) {
    const entities = readableEntities(spec);
    if (entities.length === 0) continue;
    const nouns = entities.map((e) => CONNECTOR_ENTITY_READS[e].noun).join(' and ');
    out.push({
      name: connectorReadCapabilityName(spec.slug),
      description:
        `Use when the user asks what is in their ${spec.name} account, or about ${nouns} ` +
        `that came from ${spec.name}. Returns the ${nouns} already synced from ${spec.name} ` +
        'into Mind Light for this organization, most recent first, with when it last synced. ' +
        `Reads the synced copy only and never calls ${spec.name} live. When ${spec.name} is ` +
        'not connected it returns connected false and no records; say so rather than guessing.',
      access: 'read',
      scope: 'workspace',
      domain: 'donors',
      input: {
        type: 'object',
        properties: {
          entity: {
            type: 'string',
            enum: entities,
            description: `Which synced records to read. Defaults to ${entities[0]}.`,
          },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: MAX_LIMIT,
            description: `How many records to return. Defaults to ${DEFAULT_LIMIT}.`,
          },
        },
        required: [],
      },
      output: {
        type: 'object',
        description: `Synced ${spec.name} records for this organization, or an honest empty.`,
        fields: {
          connected: { type: 'boolean' },
          records: { type: 'array' },
          lastSyncedAt: { type: ['string', 'null'] },
          note: { type: 'string' },
        },
      },
      preconditions: { requiredEntities: [], requiresAuth: true },
      handler: buildHandler(spec, entities),
      tags: ['integrations', 'connector', `connector:${spec.slug}`, 'donors'],
    });
  }
  return out;
}

export const CONNECTOR_READ_CAPABILITIES: readonly Capability[] = Object.freeze(
  buildConnectorReadCapabilities(SPEC_REGISTRY),
);

export const CONNECTOR_READ_CAPABILITY_NAMES: readonly string[] = CONNECTOR_READ_CAPABILITIES.map(
  (c) => c.name,
);

/** The connector slug behind a generated read capability, or null. */
export function connectorSlugForCapability(name: string): string | null {
  const cap = CONNECTOR_READ_CAPABILITIES.find((c) => c.name === name);
  const tag = cap?.tags?.find((t) => t.startsWith('connector:'));
  return tag ? tag.slice('connector:'.length) : null;
}
