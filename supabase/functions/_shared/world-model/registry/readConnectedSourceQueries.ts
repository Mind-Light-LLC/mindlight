/**
 * Query executors for the universal `read_connected_source` capability.
 *
 * Strictly explicit column select lists: never selects `raw_data`, encrypted
 * PII columns, or credential tables. Filters out soft-deleted (`deleted_at`)
 * and upstream-voided (`status = 'voided_upstream'`) rows.
 *
 * Strict Deno TS. No `any`. No em dashes.
 */

import { canonicalProvider } from './connectorConnections.ts';
import type { CapabilityContext, SupabaseFilterBuilder } from './types.ts';

const SCAN_MULTIPLIER = 3;

export const CONNECTED_SOURCE_ENTITIES = [
  'gift',
  'constituent',
  'transaction',
  'account',
  'grant_application',
  'event',
  'service_delivery',
  'service_episode',
  'inventory',
  'document',
] as const;

export const FOOD_INVENTORY_PROVIDERS: ReadonlySet<string> = new Set([
  'mealconnect',
  'primarius',
  'ceres',
  'pantrysoft',
]);

export function parseDonorSiteFromBasis(basis: unknown): string | null {
  if (typeof basis !== 'string') return null;
  const match = /(?:^|\|)site:([^|]+)/.exec(basis);
  const site = match?.[1]?.trim() ?? '';
  return site.length > 0 ? site : null;
}

export type ConnectedSourceEntity = (typeof CONNECTED_SOURCE_ENTITIES)[number];
export type SourceRow = Record<string, unknown>;

type NotFilterable = SupabaseFilterBuilder & {
  not?: (column: string, operator: string, value: unknown) => SupabaseFilterBuilder;
};

function asRec(v: unknown): SourceRow {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as SourceRow) : {};
}

async function runQuery(q: SupabaseFilterBuilder): Promise<{ rows: SourceRow[]; failed: boolean }> {
  const { data, error } = await q;
  if (error) return { rows: [], failed: true };
  return { rows: Array.isArray(data) ? (data as SourceRow[]) : [], failed: false };
}

function mergeById(
  batches: ReadonlyArray<SourceRow[]>,
  orderCol: string,
  limit: number,
): SourceRow[] {
  const byId = new Map<string, SourceRow>();
  for (const list of batches) {
    for (const r of list) {
      const id = String(r.id ?? '');
      if (id) byId.set(id, r);
    }
  }
  return [...byId.values()]
    .sort((a, b) => String(b[orderCol] ?? '').localeCompare(String(a[orderCol] ?? '')))
    .slice(0, limit);
}

export async function queryConnectedSourceRows(
  ctx: CapabilityContext,
  nonprofitId: string,
  slug: string,
  entity: ConnectedSourceEntity,
  connectorIds: readonly string[],
  limit: number,
): Promise<{ rows: SourceRow[]; sourceTable: string; failed: boolean }> {
  const scanCap = Math.min(limit * SCAN_MULTIPLIER, 150);

  if (entity === 'constituent') {
    const CONTACT_COLS =
      'id, first_name, last_name, org_name, entity_type, donor_type, total_given, gift_count, first_gift_date, last_gift_date, address_city, address_state, tags, source_updated_at, updated_at';
    const base = () =>
      ctx.db.from('crm_contacts').select(CONTACT_COLS).eq('nonprofit_id', nonprofitId);
    const reads: Array<Promise<{ rows: SourceRow[]; failed: boolean }>> = [];
    if (connectorIds.length > 0) {
      reads.push(
        runQuery(
          base()
            .in('connector_id', [...connectorIds])
            .order('updated_at', { ascending: false })
            .limit(limit),
        ),
      );
    }
    if (FOOD_INVENTORY_PROVIDERS.has(slug)) {
      reads.push(
        runQuery(
          base()
            .eq('entity_type', 'organization')
            .order('updated_at', { ascending: false })
            .limit(scanCap),
        ).then((out) => ({
          failed: out.failed,
          rows: out.rows.filter((row) => {
            const tags = Array.isArray(row.tags) ? row.tags : [];
            const tagged = tags.some(
              (t) => typeof t === 'string' && t.trim().toLowerCase() === `source:${slug}`,
            );
            const srcSys =
              typeof row.source_system === 'string' &&
              canonicalProvider(row.source_system) === slug;
            return tagged || srcSys;
          }),
        })),
      );
    }
    const legacyCol: Readonly<Record<string, string>> = {
      littlegreenlight: 'lgl_constituent_id',
      salesforce: 'salesforce_contact_id',
      stripe: 'stripe_customer_id',
      quickbooks: 'quickbooks_customer_id',
    };
    const leg = legacyCol[slug];
    if (leg) {
      const q = base() as NotFilterable;
      if (typeof q.not === 'function') {
        reads.push(
          runQuery(q.not(leg, 'is', null).order('updated_at', { ascending: false }).limit(limit)),
        );
      }
    }
    const res = await Promise.all(reads);
    return {
      rows: mergeById(
        res.map((r) => r.rows),
        'updated_at',
        limit,
      ),
      sourceTable: 'crm_contacts',
      failed: res.length > 0 && res.every((r) => r.failed),
    };
  }

  if (entity === 'gift') {
    const DONATION_COLS =
      'id, amount, deductible_amount, currency, status, received_date, created_at, donor_name, campaign, fund, appeal, gift_type, integration_source, source';
    const base = () =>
      ctx.db.from('donations').select(DONATION_COLS).eq('nonprofit_id', nonprofitId);
    const reads: Array<Promise<{ rows: SourceRow[]; failed: boolean }>> = [
      runQuery(
        base()
          .eq('integration_source', slug)
          .order('created_at', { ascending: false })
          .limit(limit),
      ),
      runQuery(base().eq('source', slug).order('created_at', { ascending: false }).limit(limit)),
    ];
    if (connectorIds.length > 0) {
      reads.push(
        runQuery(
          base()
            .in('connector_id', [...connectorIds])
            .order('created_at', { ascending: false })
            .limit(limit),
        ),
      );
    }
    const legacyCol: Readonly<Record<string, string>> = {
      littlegreenlight: 'lgl_gift_id',
      salesforce: 'salesforce_opportunity_id',
      stripe: 'stripe_payment_intent_id',
    };
    const leg = legacyCol[slug];
    if (leg) {
      const q = base() as NotFilterable;
      if (typeof q.not === 'function') {
        reads.push(
          runQuery(q.not(leg, 'is', null).order('created_at', { ascending: false }).limit(limit)),
        );
      }
    }
    const res = await Promise.all(reads);
    return {
      rows: mergeById(
        res.map((r) => r.rows),
        'created_at',
        limit,
      ),
      sourceTable: 'donations',
      failed: res.every((r) => r.failed),
    };
  }

  if (entity === 'transaction') {
    const TRANSACTION_COLS =
      'id, transaction_date, amount, currency, transaction_type, category, account_name, vendor_name, customer_name, memo, description, fund_type, program_area, status, source, updated_at';
    const base = () =>
      ctx.db
        .from('financial_transactions')
        .select(TRANSACTION_COLS)
        .eq('nonprofit_id', nonprofitId);
    const reads: Array<Promise<{ rows: SourceRow[]; failed: boolean }>> = [
      runQuery(
        base().eq('source', slug).order('transaction_date', { ascending: false }).limit(scanCap),
      ),
    ];
    if (connectorIds.length > 0) {
      reads.push(
        runQuery(
          base()
            .in('connector_id', [...connectorIds])
            .order('transaction_date', { ascending: false })
            .limit(scanCap),
        ),
      );
    }
    const res = await Promise.all(reads);
    const active = res.map((r) =>
      r.rows.filter((row) => String(row.status ?? '').toLowerCase() !== 'voided_upstream'),
    );
    return {
      rows: mergeById(active, 'transaction_date', limit),
      sourceTable: 'financial_transactions',
      failed: res.every((r) => r.failed),
    };
  }

  if (entity === 'account') {
    const ACCOUNT_COLS =
      'id, name, account_number, account_type, classification, fund_type, function_type, is_active, source, updated_at, deleted_at';
    const base = () =>
      ctx.db.from('chart_of_accounts').select(ACCOUNT_COLS).eq('nonprofit_id', nonprofitId);
    const reads: Array<Promise<{ rows: SourceRow[]; failed: boolean }>> = [
      runQuery(base().eq('source', slug).order('updated_at', { ascending: false }).limit(scanCap)),
    ];
    if (connectorIds.length > 0) {
      reads.push(
        runQuery(
          base()
            .in('connector_id', [...connectorIds])
            .order('updated_at', { ascending: false })
            .limit(scanCap),
        ),
      );
    }
    const res = await Promise.all(reads);
    const active = res.map((r) => r.rows.filter((row) => row.deleted_at == null));
    return {
      rows: mergeById(active, 'updated_at', limit).map(({ deleted_at: _d, ...clean }) => clean),
      sourceTable: 'chart_of_accounts',
      failed: res.every((r) => r.failed),
    };
  }

  if (entity === 'grant_application') {
    const res = await runQuery(
      ctx.db
        .from('nonprofit_grant_applications')
        .select(
          'id, status, amount_requested, amount_awarded, submitted_date, decision_date, reminder_date, notes, creation_context, updated_at',
        )
        .eq('nonprofit_id', nonprofitId)
        .order('updated_at', { ascending: false })
        .limit(scanCap),
    );
    const matched = res.rows
      .filter((row) => {
        const cc = asRec(row.creation_context);
        const srcProv =
          typeof cc.source_provider === 'string' ? canonicalProvider(cc.source_provider) : '';
        const srcConn = typeof cc.source_connector_id === 'string' ? cc.source_connector_id : '';
        return srcProv === slug || (srcConn.length > 0 && connectorIds.includes(srcConn));
      })
      .slice(0, limit)
      .map((row) => {
        const cc = asRec(row.creation_context);
        return {
          id: row.id,
          status: row.status ?? null,
          funder_name: typeof cc.funder_name === 'string' ? cc.funder_name : null,
          opportunity_title: typeof cc.opportunity_title === 'string' ? cc.opportunity_title : null,
          external_id: typeof cc.external_id === 'string' ? cc.external_id : null,
          amount_requested: row.amount_requested ?? null,
          amount_awarded: row.amount_awarded ?? null,
          submitted_date: row.submitted_date ?? null,
          decision_date: row.decision_date ?? null,
          deadline: row.reminder_date ?? null,
          source_provider: slug,
          updated_at: row.updated_at ?? null,
        };
      });
    return { rows: matched, sourceTable: 'nonprofit_grant_applications', failed: res.failed };
  }

  if (entity === 'event') {
    const res = await runQuery(
      ctx.db
        .from('nonprofit_events')
        .select(
          'id, title, event_date, event_type, location, current_attendees, actual_revenue, status, event_metadata, created_at',
        )
        .eq('nonprofit_id', nonprofitId)
        .order('created_at', { ascending: false })
        .limit(scanCap),
    );
    const matched = res.rows
      .filter((row) => {
        const meta = asRec(row.event_metadata);
        const prov =
          typeof meta.source_provider === 'string'
            ? canonicalProvider(meta.source_provider)
            : typeof meta.source === 'string'
              ? canonicalProvider(meta.source)
              : '';
        return prov === slug;
      })
      .slice(0, limit)
      .map(({ event_metadata: _m, ...clean }) => ({ ...clean, source_provider: slug }));
    return { rows: matched, sourceTable: 'nonprofit_events', failed: res.failed };
  }

  if (entity === 'service_delivery') {
    const res = await runQuery(
      ctx.db
        .from('service_events')
        .select(
          'id, program_id, service_label, quantity, unit, occurred_at, source_system, updated_at, deleted_at',
        )
        .eq('nonprofit_id', nonprofitId)
        .eq('source_system', slug)
        .order('occurred_at', { ascending: false })
        .limit(scanCap),
    );
    const active = res.rows
      .filter((r) => r.deleted_at == null)
      .slice(0, limit)
      .map(({ deleted_at: _d, ...clean }) => clean);
    return { rows: active, sourceTable: 'service_events', failed: res.failed };
  }

  if (entity === 'service_episode') {
    const res = await runQuery(
      ctx.db
        .from('program_enrollments')
        .select(
          'id, program_id, status, stage, enrolled_at, exited_at, source_system, updated_at, deleted_at',
        )
        .eq('nonprofit_id', nonprofitId)
        .eq('source_system', slug)
        .order('enrolled_at', { ascending: false })
        .limit(scanCap),
    );
    const active = res.rows
      .filter((r) => r.deleted_at == null)
      .slice(0, limit)
      .map(({ deleted_at: _d, ...clean }) => clean);
    return { rows: active, sourceTable: 'program_enrollments', failed: res.failed };
  }

  if (entity === 'inventory') {
    const INVENTORY_COLS =
      'id, as_of_date, category, quantity, unit_of_measure, unit_value, total_value, valuation_basis, source_system, external_id, updated_at, deleted_at';
    const base = () =>
      ctx.db.from('contributed_inventory').select(INVENTORY_COLS).eq('nonprofit_id', nonprofitId);
    const reads: Array<Promise<{ rows: SourceRow[]; failed: boolean }>> = [
      runQuery(
        base().eq('source_system', slug).order('as_of_date', { ascending: false }).limit(scanCap),
      ),
    ];
    if (connectorIds.length > 0) {
      reads.push(
        runQuery(
          base()
            .in('connector_id', [...connectorIds])
            .order('as_of_date', { ascending: false })
            .limit(scanCap),
        ),
      );
    }
    const res = await Promise.all(reads);
    const active = res.map((r) => r.rows.filter((row) => row.deleted_at == null));
    const merged = mergeById(active, 'as_of_date', limit).map(({ deleted_at: _d, ...clean }) => {
      const explicitSite =
        typeof clean.donor_site === 'string' && clean.donor_site.trim().length > 0
          ? clean.donor_site.trim()
          : null;
      return {
        ...clean,
        donor_site: explicitSite ?? parseDonorSiteFromBasis(clean.valuation_basis),
      };
    });
    return {
      rows: merged,
      sourceTable: 'contributed_inventory',
      failed: res.every((r) => r.failed),
    };
  }

  const res = await runQuery(
    ctx.db
      .from('workspace_files')
      .select(
        'id, title, mime_type, discipline, folder, source_system, created_at, updated_at, deleted_at',
      )
      .eq('nonprofit_id', nonprofitId)
      .eq('source_system', slug)
      .order('created_at', { ascending: false })
      .limit(scanCap),
  );
  const active = res.rows
    .filter((r) => r.deleted_at == null)
    .slice(0, limit)
    .map(({ deleted_at: _d, ...clean }) => clean);
  return { rows: active, sourceTable: 'workspace_files', failed: res.failed };
}
