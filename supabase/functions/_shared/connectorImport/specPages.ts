/**
 * Universal spec-driven chunked slice source (`connectorImport/specPages.ts`).
 *
 * Executes ANY `ConnectorSpec` resolved from `specFor`, `getBuiltinDynamicConnectorSpec`,
 * or `loadDynamicConnectorSpec` one page at a time inside bounded 20s worker
 * slices (`fetchSinglePage`), projecting and persisting each page immediately
 * via `specDrivenMapping.ts` and `specDrivenPersistence.ts` with 100% `raw_data`
 * (`source_record`) passthrough and per-row quarantine. No `any`. No em dashes.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import type { CanonicalConstituent, CanonicalGift } from '../adapters/mappers/canonical.ts';
import type { CanonicalGrantApplication } from '../adapters/mappers/canonicalGrants.ts';
import {
  ledgerDirection,
  mapFinancialEdgeAccount,
  mapFinancialEdgeDistribution,
  signedAmount,
} from '../adapters/mappers/financialEdge.ts';
import type { RowContext } from '../adapters/mappers/rows.ts';
import {
  type CanonicalFinancialAccount,
  type CanonicalFinancialTransaction,
  toFinancialAccount,
  toFinancialTransaction,
} from '../adapters/specDrivenFinance.ts';
import {
  asObj,
  mapRecord,
  toConstituent,
  toGift,
  toGrantApplication,
} from '../adapters/specDrivenMapping.ts';
import { writeSpecDrivenRows } from '../adapters/specDrivenPersistence.ts';
import { type PageState, readPath } from '../connectors/runtime/paging.ts';
import { fetchSinglePage, type RuntimeDeps } from '../connectors/runtime/restApiKey.ts';
import type { EntityMapSpec } from '../connectors/types.ts';
import { resolveExecutableSpec, type SpecSliceDeps } from './specPagesAuth.ts';
import {
  type ChunkedConnectorSliceSource,
  type ChunkedSlicePageInput,
  type ChunkedSlicePageOutcome,
  ConnectorAuthError,
  type ImportCursor,
  type QuarantinedRecord,
  RateLimitRetryError,
} from './types.ts';

function isCorruptNumericField(
  entity: EntityMapSpec,
  rawObj: Record<string, unknown>,
  key: string,
) {
  const path = entity.map?.[key];
  const val = path ? readPath(rawObj, path) : rawObj[key];
  if (typeof val !== 'string' || !val.trim()) return false;
  const cleaned = val.replace(/[$,\s]/g, '');
  return cleaned.length > 0 && Number.isNaN(Number(cleaned));
}

function projectPageEntities(
  endpointKey: string,
  canonicalSlug: string,
  entities: Record<string, EntityMapSpec>,
  items: unknown[],
): {
  constituents: CanonicalConstituent[];
  gifts: CanonicalGift[];
  grants: CanonicalGrantApplication[];
  accounts: CanonicalFinancialAccount[];
  transactions: CanonicalFinancialTransaction[];
  quarantined: QuarantinedRecord[];
  amountDelta: number;
} {
  const constituents: CanonicalConstituent[] = [];
  const gifts: CanonicalGift[] = [];
  const grants: CanonicalGrantApplication[] = [];
  const accounts: CanonicalFinancialAccount[] = [];
  const transactions: CanonicalFinancialTransaction[] = [];
  const quarantined: QuarantinedRecord[] = [];
  let amountDelta = 0;

  if (canonicalSlug === 'financialedge') {
    for (let i = 0; i < items.length; i += 1) {
      const rawObj = asObj(items[i]);
      if (endpointKey === 'accounts') {
        const mapped = mapFinancialEdgeAccount(rawObj, { segments: [], codes: new Map() });
        if (!mapped.external_id) {
          quarantined.push({
            external_id: `fe_acct_${i}`,
            phase: endpointKey,
            message: 'Missing Financial Edge account id',
          });
          continue;
        }
        accounts.push({
          external_id: mapped.external_id,
          name: mapped.name,
          number: mapped.account_number ?? undefined,
          account_type: mapped.category ?? undefined,
          restriction: mapped.account_class ?? undefined,
          is_active: mapped.is_active,
          source_updated_at: mapped.source_updated_at,
          source_record: rawObj,
        });
      } else {
        const dist = mapFinancialEdgeDistribution(rawObj);
        if (!dist.external_id || !dist.post_date) {
          quarantined.push({
            external_id: dist.external_id || `fe_dist_${i}`,
            phase: endpointKey,
            message: 'Missing distribution id or post_date',
          });
          continue;
        }
        const dir = ledgerDirection(dist.account_class);
        transactions.push({
          external_id: `fe_dist_${dist.external_id}`,
          posted_at: dist.post_date,
          amount: Math.abs(signedAmount(dist.type_code, dist.amount)),
          entry_type: dir === 'income' ? 'credit' : 'expense',
          fund: dist.account_class ?? undefined,
          program_name: dist.project_id ?? undefined,
          memo: dist.journal ?? dist.reference,
          reference: dist.reference,
          source_updated_at: dist.source_updated_at,
          source_record: rawObj,
        });
      }
    }
    return { constituents, gifts, grants, accounts, transactions, quarantined, amountDelta };
  }

  const matching = Object.entries(entities).filter(([, e]) => e.from === endpointKey);
  for (const [entityName, entitySpec] of matching) {
    for (let idx = 0; idx < items.length; idx += 1) {
      const rawItem = items[idx];
      if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
        quarantined.push({
          external_id: `${endpointKey}_row_${idx}`,
          phase: endpointKey,
          message: 'Vendor record is not a JSON object',
        });
        continue;
      }
      const rawObj = rawItem as Record<string, unknown>;
      try {
        const mapped = mapRecord(entitySpec, rawItem);
        if (entityName === 'constituent') {
          const c = toConstituent(mapped, rawItem);
          if (!c.external_id) {
            quarantined.push({
              external_id: `${endpointKey}_row_${idx}`,
              phase: endpointKey,
              message: 'Missing constituent external_id',
            });
            continue;
          }
          constituents.push(c);
        } else if (entityName === 'gift') {
          if (isCorruptNumericField(entitySpec, rawObj, 'amount')) {
            quarantined.push({
              external_id: String(mapped.external_id ?? `${endpointKey}_row_${idx}`),
              phase: endpointKey,
              message: 'Corrupt non-numeric gift amount',
            });
            continue;
          }
          const g = toGift(mapped, rawItem);
          if (!g.external_id) {
            quarantined.push({
              external_id: `${endpointKey}_row_${idx}`,
              phase: endpointKey,
              message: 'Missing gift external_id',
            });
            continue;
          }
          if (!g.constituent_external_id && typeof rawObj.ConstituentId === 'number') {
            g.constituent_external_id = String(rawObj.ConstituentId);
          } else if (!g.constituent_external_id && typeof rawObj.ConstituentId === 'string') {
            g.constituent_external_id = rawObj.ConstituentId;
          }
          gifts.push(g);
          amountDelta += Number.isFinite(g.amount) ? g.amount : 0;
        } else if (entityName === 'grant_application') {
          if (
            isCorruptNumericField(entitySpec, rawObj, 'amount_requested') ||
            isCorruptNumericField(entitySpec, rawObj, 'amount_awarded')
          ) {
            quarantined.push({
              external_id: String(mapped.external_id ?? `${endpointKey}_row_${idx}`),
              phase: endpointKey,
              message: 'Corrupt non-numeric grant amount',
            });
            continue;
          }
          const gr = toGrantApplication(mapped, rawItem);
          if (!gr.external_id) {
            quarantined.push({
              external_id: `${endpointKey}_row_${idx}`,
              phase: endpointKey,
              message: 'Missing grant external_id',
            });
            continue;
          }
          grants.push(gr);
        } else if (entityName === 'account' || entityName === 'financial_account') {
          const acct = toFinancialAccount(mapped, rawItem);
          if (!acct.external_id) {
            quarantined.push({
              external_id: `${endpointKey}_row_${idx}`,
              phase: endpointKey,
              message: 'Missing financial account external_id',
            });
            continue;
          }
          accounts.push(acct);
        } else if (entityName === 'ledger_entry' || entityName === 'financial_transaction') {
          if (isCorruptNumericField(entitySpec, rawObj, 'amount')) {
            quarantined.push({
              external_id: String(mapped.external_id ?? `${endpointKey}_row_${idx}`),
              phase: endpointKey,
              message: 'Corrupt non-numeric transaction amount',
            });
            continue;
          }
          const tx = toFinancialTransaction(mapped, rawItem);
          if (!tx.external_id) {
            quarantined.push({
              external_id: `${endpointKey}_row_${idx}`,
              phase: endpointKey,
              message: 'Missing financial transaction external_id',
            });
            continue;
          }
          transactions.push(tx);
          amountDelta += Number.isFinite(tx.amount) ? tx.amount : 0;
        }
      } catch (err) {
        quarantined.push({
          external_id: `${endpointKey}_row_${idx}`,
          phase: endpointKey,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  return { constituents, gifts, grants, accounts, transactions, quarantined, amountDelta };
}

export function createSpecSliceSource(
  client: SupabaseClient,
  providerSlug: string,
  deps: SpecSliceDeps = {},
): ChunkedConnectorSliceSource {
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = deps.now ?? (() => Date.now());
  const maxInlineWaitMs = deps.maxInlineWaitMs ?? 5_000;

  return {
    provider: providerSlug,

    async processPage(input: ChunkedSlicePageInput): Promise<ChunkedSlicePageOutcome> {
      const {
        nonprofitId,
        connectorId,
        runId,
        cursor,
        nowIso,
        signal,
        forceOverwrite,
        isScheduledSweep,
      } = input;
      if (signal.aborted) throw new Error(`${providerSlug} import slice ran out of time`);

      const resolved = await resolveExecutableSpec(
        client,
        nonprofitId,
        connectorId,
        providerSlug,
        deps,
      );
      const { spec, canonicalSlug, baseUrl, headers, authorize, firstPageOverride, endpointOrder } =
        resolved;

      const endpointIndex = cursor.endpointIndex ?? 0;
      const endpointKey = cursor.endpointKey ?? endpointOrder[endpointIndex];
      if (!endpointKey || !spec.endpoints[endpointKey]) {
        return { nextCursor: null, countsDelta: {}, quarantined: [] };
      }

      const pageState: PageState = {
        index: cursor.page,
        taken: cursor.taken ?? 0,
        ...(cursor.cursor ? { cursor: cursor.cursor } : {}),
      };
      const runtimeDeps: RuntimeDeps = {
        ...(resolved.request ? { request: resolved.request } : {}),
        sleep,
        now,
      };

      let pageResult;
      try {
        pageResult = await fetchSinglePage({
          spec,
          endpoint: endpointKey,
          baseUrl,
          headers,
          authorize,
          state: pageState,
          deps: runtimeDeps,
          firstPageOverride,
          maxInlineWaitMs,
          onRateLimitExceedsSlice: (ms) => new RateLimitRetryError(providerSlug, ms),
        });
      } catch (err) {
        if (err instanceof RateLimitRetryError || err instanceof ConnectorAuthError) throw err;
        const msg = err instanceof Error ? err.message : String(err);
        if (/\b(?:401|403)\b/.test(msg)) {
          throw new ConnectorAuthError(providerSlug, msg.includes('403') ? 403 : 401, msg);
        }
        throw err;
      }

      const projected = projectPageEntities(
        endpointKey,
        canonicalSlug,
        spec.entities,
        pageResult.items,
      );
      const ctx: RowContext = { nonprofitId, connectorId, runId, now: nowIso };
      const { result } = await writeSpecDrivenRows({
        supabase: client,
        provider: providerSlug,
        source: spec.slug,
        ctx,
        constituents: projected.constituents,
        gifts: projected.gifts,
        grants: projected.grants,
        accounts: projected.accounts,
        transactions: projected.transactions,
        warnings: [],
        forceOverwrite,
        isScheduledSweep,
      });

      const synced = asObj(result.synced);
      const countsDelta: ChunkedSlicePageOutcome['countsDelta'] = {};
      if (typeof synced.contacts === 'number' && synced.contacts > 0) {
        countsDelta.donors = synced.contacts;
      }
      if (typeof synced.donations === 'number' && synced.donations > 0) {
        countsDelta.gifts = synced.donations;
      }
      if (typeof synced.grants === 'number' && synced.grants > 0) {
        countsDelta.grants = synced.grants;
      }
      if (typeof synced.accounts === 'number' && synced.accounts > 0) {
        countsDelta.accounts = synced.accounts;
      }
      if (typeof synced.transactions === 'number' && synced.transactions > 0) {
        countsDelta.transactions = synced.transactions;
      }

      let nextCursor: ImportCursor | null = null;
      if (pageResult.nextState) {
        nextCursor = {
          phase: 'endpoints',
          endpointIndex,
          endpointKey,
          page: pageResult.nextState.index,
          taken: pageResult.nextState.taken,
          cursor: pageResult.nextState.cursor ?? null,
        };
      } else if (endpointIndex + 1 < endpointOrder.length) {
        nextCursor = {
          phase: 'endpoints',
          endpointIndex: endpointIndex + 1,
          endpointKey: endpointOrder[endpointIndex + 1],
          page: 0,
          taken: 0,
          cursor: null,
        };
      }

      return {
        nextCursor,
        countsDelta,
        amountDelta: projected.amountDelta,
        quarantined: projected.quarantined,
      };
    },
  };
}
