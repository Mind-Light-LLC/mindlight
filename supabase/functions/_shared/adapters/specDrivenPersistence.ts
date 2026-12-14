/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

/** Shared contact, donation, and finance persistence writers. No `any`. No em dashes. */
import type { CanonicalConstituent, CanonicalGift } from './mappers/canonical.ts';
import type { CanonicalGrantApplication } from './mappers/canonicalGrants.ts';
import * as fin from './specDrivenFinance.ts';
import * as rows from './mappers/rows.ts';
import * as iden from '../importIdentity.ts';
import type { ConnectorSyncResult } from '../connectorContract.ts';
import {
  buildStagedVendorDeltaSummary,
  type ConnectorCustodyMode,
  evaluateCustodyWritePolicy,
  mergeMindlightOverlays,
  resolveConnectorCustodyMode,
} from '../connectorImport/custodyPolicy.ts';
import { asObj } from './specDrivenMapping.ts';
import {
  persistGrantApplications,
  readConnectorSnapshot,
  stampAccountMetadata,
  upsertOrThrow,
  type RowOut,
  type SbClient,
} from './specDrivenGrantPersistence.ts';
import {
  loadExistingRawByExtId,
  reconcileMirroredDeletions,
} from './specDrivenReconcileDeletions.ts';

export { persistGrantApplications };

type StoredGift = Record<string, unknown>;
type RollupEntry = { amount: number; date: string | null };

export const SUPPORTED_SPEC_DRIVEN_ENTITIES: ReadonlySet<string> = new Set([
  'contact',
  'donation',
  'transaction',
  'grant_application',
]);
const FIN = new Set(['account', 'financial_account', 'ledger_entry', 'financial_transaction']);
export const canonicalPersistenceTarget = (e: string): string =>
  e === 'constituent' || e === 'contact'
    ? 'contact'
    : e === 'gift' || e === 'donation'
      ? 'donation'
      : FIN.has(e) || e === 'transaction'
        ? 'transaction'
        : e;
export const isSpecEntitySupported = (e: string): boolean =>
  SUPPORTED_SPEC_DRIVEN_ENTITIES.has(canonicalPersistenceTarget(e));

const hasFullSelect = (sb: unknown, table: string): boolean => {
  const sel = (sb as Partial<SbClient>)?.from?.(table)?.select?.('id') as
    Record<string, unknown> | undefined;
  return Boolean(
    sel &&
    typeof sel.eq === 'function' &&
    typeof sel.not === 'function' &&
    typeof sel.range === 'function',
  );
};

function rollupDonor(
  c: CanonicalConstituent,
  cid: string | null,
  connId: string,
  stored: StoredGift[],
  batch: CanonicalGift[],
  donors: Map<string, CanonicalConstituent>,
  fallback: rows.GiftAggregate | undefined,
): rows.GiftAggregate | undefined {
  if (!stored.length) return fallback;
  const email = iden.realEmail(c.email)?.toLowerCase() ?? null;
  const merged = new Map<string, RollupEntry>();
  for (const d of stored) {
    const ext = asObj(d.raw_data).constituent_external_id;
    const de = typeof d.donor_email === 'string' ? d.donor_email.toLowerCase() : null;
    const hit =
      (cid && d.crm_contact_id === cid) ||
      (d.connector_id === connId && ext === c.external_id) ||
      (email && de === email);
    if (!hit) continue;
    const amt = Number(d.amount ?? 0);
    const key = d.external_id
      ? `${String(d.connector_id ?? '')}:${String(d.external_id)}`
      : `id:${String(d.id ?? merged.size)}`;
    merged.set(key, {
      amount: Number.isFinite(amt) ? amt : 0,
      date: typeof d.received_date === 'string' ? d.received_date : null,
    });
  }
  for (const g of batch) {
    const ge = rows.donorRefForGift(g, donors)?.email?.toLowerCase() ?? null;
    if (g.constituent_external_id !== c.external_id && !(email && ge === email)) continue;
    merged.set(`${connId}:${g.external_id}`, {
      amount: Number.isFinite(g.amount) ? g.amount : 0,
      date: g.received_date ?? null,
    });
  }
  if (!merged.size) return fallback;
  let total = 0;
  let firstDate: string | null = null;
  let lastDate: string | null = null;
  for (const e of merged.values()) {
    total += e.amount;
    if (e.date) {
      if (!firstDate || e.date < firstDate) firstDate = e.date;
      if (!lastDate || e.date > lastDate) lastDate = e.date;
    }
  }
  return { total, count: merged.size, firstDate, lastDate };
}

export async function persistContactsAndDonations(input: {
  supabase: unknown;
  ctx: rows.RowContext;
  source: string;
  constituents: CanonicalConstituent[];
  gifts: CanonicalGift[];
  extraDonationFields?: (gift: CanonicalGift) => Record<string, unknown>;
}) {
  const { supabase, ctx, source, constituents: cs, gifts, extraDonationFields } = input;
  const sb = supabase as SbClient;
  const donors = rows.donorLookup(cs);
  const byDonor = rows.aggregateGifts(gifts);
  const full = hasFullSelect(supabase, 'crm_contacts');
  const readExtMap = () =>
    iden.loadContactIdsBySourceId(
      supabase as iden.ContactLookupClient,
      ctx.nonprofitId,
      'raw_data->>external_id',
    );
  let extMap = full && (cs.length || gifts.length) ? await readExtMap() : new Map<string, string>();
  let stored: StoredGift[] = [];
  if (full && (cs.length || gifts.length) && hasFullSelect(supabase, 'donations')) {
    const cols =
      'id, connector_id, external_id, crm_contact_id, donor_email, amount, received_date, raw_data';
    stored = await iden.fetchAllPages<StoredGift>(
      (f, t) =>
        sb
          .from('donations')
          .select(cols)
          .eq('nonprofit_id', ctx.nonprofitId)
          .not('amount', 'is', null)
          .range(f, t) as PromiseLike<RowOut>,
    );
  }
  const existingContactRaw = await loadExistingRawByExtId(
    supabase,
    'crm_contacts',
    ctx.nonprofitId,
    'raw_data->>external_id',
    cs.map((c) => c.external_id).filter(Boolean),
  );
  const aggFor = (c: CanonicalConstituent, cid: string | null) =>
    rollupDonor(c, cid, ctx.connectorId, stored, gifts, donors, byDonor.get(c.external_id));
  const cRows = cs.map((c) => {
    const base = rows.constituentRow(c, ctx, source, aggFor(c, extMap.get(c.external_id) ?? null));
    return {
      ...base,
      raw_data: mergeMindlightOverlays(base.raw_data, existingContactRaw.get(c.external_id)),
    };
  });
  if (cRows.length) {
    if (full) {
      const extOf = (r: iden.ContactRow) => {
        const v = asObj(r.raw_data).external_id;
        return typeof v === 'string' && v ? v : null;
      };
      await iden.writeContactRows(
        supabase as iden.ContactRowsClient,
        iden.planContactRowWrites(cRows, extOf, extMap),
        source,
      );
      extMap = await readExtMap();
    } else {
      await upsertOrThrow(
        sb,
        'crm_contacts',
        cRows,
        'nonprofit_id, email',
        `${source} contact upsert`,
      );
    }
  }
  const existingGiftRaw = await loadExistingRawByExtId(
    supabase,
    'donations',
    ctx.nonprofitId,
    'external_id',
    gifts.map((g) => g.external_id).filter(Boolean),
  );
  const gRows = gifts.map((g) => {
    const cid = g.constituent_external_id ? (extMap.get(g.constituent_external_id) ?? null) : null;
    const base = rows.giftRow(
      g,
      ctx,
      source,
      rows.normalizeDonationStatus(g.status),
      rows.donorRefForGift(g, donors),
      cid,
    );
    const merged = {
      ...base,
      raw_data: mergeMindlightOverlays(base.raw_data, existingGiftRaw.get(g.external_id)),
    };
    return extraDonationFields ? { ...merged, ...extraDonationFields(g) } : merged;
  });
  if (gRows.length) {
    const { error } = (await sb
      .from('donations')
      .upsert(gRows, { onConflict: 'nonprofit_id, connector_id, external_id' })) as {
      error?: { message: string } | null;
    };
    if (error) throw new Error(`${source} donation upsert failed: ${error.message}`);
  }
  if (gRows.length && full && typeof sb.from('crm_contacts')?.update === 'function') {
    const seen = new Set(cs.map((c) => c.external_id));
    for (const extId of new Set(
      gifts
        .map((g) => g.constituent_external_id)
        .filter((id): id is string => Boolean(id && !seen.has(id))),
    )) {
      const cid = extMap.get(extId);
      const agg = cid ? aggFor({ external_id: extId, entity_type: 'person' }, cid) : undefined;
      if (!cid || !agg) continue;
      await sb
        .from('crm_contacts')
        .update({
          total_given: agg.total,
          gift_count: agg.count,
          first_gift_date: agg.firstDate,
          last_gift_date: agg.lastDate,
          updated_at: ctx.now,
        })
        .eq('id', cid)
        .eq('nonprofit_id', ctx.nonprofitId);
    }
  }
  const giftTotalAmount = gifts.reduce((s, g) => s + (Number.isFinite(g.amount) ? g.amount : 0), 0);
  return { contacts: cRows.length, donations: gRows.length, giftTotalAmount };
}

export interface SpecDrivenWriteInput {
  supabase: unknown;
  provider: string;
  source: string;
  ctx: rows.RowContext;
  constituents: CanonicalConstituent[];
  gifts: CanonicalGift[];
  grants: CanonicalGrantApplication[];
  accounts: fin.CanonicalFinancialAccount[];
  transactions: fin.CanonicalFinancialTransaction[];
  warnings: string[];
  custodyMode?: ConnectorCustodyMode;
  isScheduledSweep?: boolean;
  forceOverwrite?: boolean;
  syncMode?: 'full' | 'incremental';
  isTruncated?: boolean;
  walkedEntities?: ReadonlySet<string>;
}

export async function writeSpecDrivenRows(
  i: SpecDrivenWriteInput,
): Promise<{ result: ConnectorSyncResult; giftTotalAmount: number }> {
  const sb = i.supabase as SbClient;
  const snap = await readConnectorSnapshot(i.supabase, i.ctx.nonprofitId, i.provider);
  const custodyMode = i.custodyMode ?? resolveConnectorCustodyMode(snap?.settings, i.provider);
  const decision = evaluateCustodyWritePolicy({
    custodyMode,
    isScheduledSweep: i.isScheduledSweep,
    forceOverwrite: i.forceOverwrite,
  });
  if (decision.action !== 'allow_write') {
    if (decision.action === 'stage_adopted_delta') {
      const staged = buildStagedVendorDeltaSummary({
        provider: i.provider,
        detectedAt: i.ctx.now,
        counts: {
          contacts: i.constituents.length,
          donations: i.gifts.length,
          grants: i.grants.length,
          accounts: i.accounts.length,
          transactions: i.transactions.length,
        },
        externalIds: [
          ...i.constituents.map((c) => c.external_id),
          ...i.gifts.map((g) => g.external_id),
          ...i.grants.map((g) => g.external_id),
          ...i.transactions.map((t) => t.external_id),
        ],
      });
      await stampAccountMetadata(
        i.supabase,
        i.ctx.nonprofitId,
        i.provider,
        { ...asObj(snap?.account_metadata), pending_vendor_deltas: staged },
        i.ctx.now,
      );
    }
    const warnings = [...i.warnings, ...(decision.reason ? [decision.reason] : [])];
    return {
      giftTotalAmount: 0,
      result: {
        provider: i.provider,
        connectorId: i.ctx.connectorId,
        runId: i.ctx.runId,
        synced: { contacts: 0, donations: 0 },
        warnings,
      },
    };
  }

  const { contacts, donations, giftTotalAmount } = await persistContactsAndDonations({
    supabase: i.supabase,
    ctx: i.ctx,
    source: i.source,
    constituents: i.constituents,
    gifts: i.gifts,
  });
  const grantsSynced = await persistGrantApplications(i.supabase, i.ctx, i.source, i.grants);
  const existingAcctRaw = await loadExistingRawByExtId(
    i.supabase,
    'chart_of_accounts',
    i.ctx.nonprofitId,
    'external_id',
    i.accounts.map((a) => a.external_id).filter(Boolean),
  );
  const existingTxRaw = await loadExistingRawByExtId(
    i.supabase,
    'financial_transactions',
    i.ctx.nonprofitId,
    'external_id',
    i.transactions.map((t) => t.external_id).filter(Boolean),
  );
  const { rows: rawARows, classMap } = fin.buildChartOfAccountRows(i.accounts, i.ctx, i.source);
  const aRows = rawARows.map((r) => ({
    ...r,
    raw_data: mergeMindlightOverlays(r.raw_data, existingAcctRaw.get(String(r.external_id ?? ''))),
  }));
  const tRows = fin
    .buildFinancialTransactionRows(i.transactions, i.ctx, i.source, classMap)
    .map((r) => ({
      ...r,
      raw_data: mergeMindlightOverlays(r.raw_data, existingTxRaw.get(String(r.external_id ?? ''))),
    }));
  await upsertOrThrow(
    sb,
    'chart_of_accounts',
    aRows,
    'nonprofit_id, source, external_id',
    `${i.source} account upsert`,
  );
  await upsertOrThrow(
    sb,
    'financial_transactions',
    tRows,
    'nonprofit_id, source, external_id',
    `${i.source} transaction upsert`,
  );
  if (
    i.syncMode === 'full' &&
    !i.isTruncated &&
    custodyMode === 'mirrored' &&
    i.walkedEntities &&
    i.walkedEntities.size > 0
  ) {
    await reconcileMirroredDeletions({
      supabase: i.supabase,
      nonprofitId: i.ctx.nonprofitId,
      source: i.source,
      now: i.ctx.now,
      walkedEntities: i.walkedEntities,
      seenAccountExternalIds: new Set(i.accounts.map((a) => a.external_id).filter(Boolean)),
      seenTransactionExternalIds: new Set(i.transactions.map((t) => t.external_id).filter(Boolean)),
    });
  }
  return {
    giftTotalAmount,
    result: {
      provider: i.provider,
      connectorId: i.ctx.connectorId,
      runId: i.ctx.runId,
      synced: {
        contacts: contacts,
        donations: donations,
        ...(grantsSynced ? { grants: grantsSynced } : {}),
        ...(aRows.length ? { accounts: aRows.length } : {}),
        ...(tRows.length ? { transactions: tRows.length } : {}),
      },
      ...(i.warnings.length ? { warnings: i.warnings } : {}),
    },
  };
}
