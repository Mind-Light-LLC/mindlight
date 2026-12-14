/**
 * Stripe Connect 200k-row chunked slice source (`connectorImport/stripePages.ts`).
 *
 * Walks `customers`, `payment_intents`, and `payouts` sequentially across
 * worker slices using `starting_after` (`last_item_id`) checkpoints via
 * `fetchStripeListPage`, persisting constituents, gifts, and payout ledger
 * rows with full `source_record` passthrough. No `any`. No em dashes.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import type { CanonicalConstituent, CanonicalGift } from '../adapters/mappers/canonical.ts';
import type { RowContext } from '../adapters/mappers/rows.ts';
import type { CanonicalFinancialTransaction } from '../adapters/specDrivenFinance.ts';
import { asObj, mapRecord, toConstituent, toGift } from '../adapters/specDrivenMapping.ts';
import { writeSpecDrivenRows } from '../adapters/specDrivenPersistence.ts';
import { stripeSpec } from '../connectors/specs/stripe.ts';
import {
  fetchStripeListPage,
  type StripeListPage,
  type StripeListParams,
} from '../stripe/listWalk.ts';
import { getStripe } from '../stripe/stripeClient.ts';
import {
  type ChunkedConnectorSliceSource,
  type ChunkedSlicePageInput,
  type ChunkedSlicePageOutcome,
  ConnectorAuthError,
  type ImportCursor,
  type ImportPhase,
  type QuarantinedRecord,
  RateLimitRetryError,
} from './types.ts';

export const STRIPE_SLICE_ENDPOINTS = ['customers', 'payment_intents', 'payouts'] as const;
export type StripeSliceEndpoint = (typeof STRIPE_SLICE_ENDPOINTS)[number];

export interface StripeResourceItem extends Record<string, unknown> {
  id: string;
}

export interface StripeSdkLike {
  customers: {
    list: (
      params: StripeListParams,
      opts?: { stripeAccount?: string },
    ) => Promise<StripeListPage<StripeResourceItem>>;
  };
  paymentIntents: {
    list: (
      params: StripeListParams,
      opts?: { stripeAccount?: string },
    ) => Promise<StripeListPage<StripeResourceItem>>;
  };
  payouts: {
    list: (
      params: StripeListParams,
      opts?: { stripeAccount?: string },
    ) => Promise<StripeListPage<StripeResourceItem>>;
  };
}

export interface StripeSliceDeps {
  stripe?: StripeSdkLike;
  stripeAccountId?: string;
  pageSize?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  maxInlineWaitMs?: number;
}

function epochSecondsToIso(value: unknown, fallbackIso: string): string {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return new Date(value * 1000).toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    const asNum = Number(value);
    if (Number.isFinite(asNum) && asNum > 0) return new Date(asNum * 1000).toISOString();
    return value.trim();
  }
  return fallbackIso;
}

async function resolveStripeAccountId(
  client: SupabaseClient,
  nonprofitId: string,
  connectorId: string,
  override?: string,
): Promise<string | undefined> {
  if (override && override.trim()) return override.trim();
  const { data: connData } = await client
    .from('integration_connectors')
    .select('account_metadata')
    .eq('id', connectorId)
    .eq('nonprofit_id', nonprofitId)
    .maybeSingle();
  const fromMeta = asObj(asObj(connData).account_metadata).stripe_account_id;
  if (typeof fromMeta === 'string' && fromMeta.trim()) return fromMeta.trim();

  const { data: npData } = await client
    .from('nonprofits')
    .select('stripe_account_id')
    .eq('id', nonprofitId)
    .maybeSingle();
  const fromNp = asObj(npData).stripe_account_id;
  return typeof fromNp === 'string' && fromNp.trim() ? fromNp.trim() : undefined;
}

function resolveEndpoint(cursor: ImportCursor): {
  endpoint: StripeSliceEndpoint;
  endpointIndex: number;
} {
  if (
    cursor.endpointKey &&
    (STRIPE_SLICE_ENDPOINTS as readonly string[]).includes(cursor.endpointKey)
  ) {
    const endpoint = cursor.endpointKey as StripeSliceEndpoint;
    return { endpoint, endpointIndex: STRIPE_SLICE_ENDPOINTS.indexOf(endpoint) };
  }
  if (
    cursor.phase === 'customers' ||
    cursor.phase === 'payment_intents' ||
    cursor.phase === 'payouts'
  ) {
    return { endpoint: cursor.phase, endpointIndex: STRIPE_SLICE_ENDPOINTS.indexOf(cursor.phase) };
  }
  const idx = cursor.endpointIndex ?? 0;
  const endpoint = STRIPE_SLICE_ENDPOINTS[idx] ?? 'customers';
  return { endpoint, endpointIndex: STRIPE_SLICE_ENDPOINTS.indexOf(endpoint) };
}

export function createStripeSliceSource(
  client: SupabaseClient,
  deps: StripeSliceDeps = {},
): ChunkedConnectorSliceSource {
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = deps.now ?? (() => Date.now());
  const maxInlineWaitMs = deps.maxInlineWaitMs ?? 5_000;

  return {
    provider: 'stripe',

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
      if (signal.aborted) throw new Error('Stripe import slice ran out of time');

      const { endpoint, endpointIndex } = resolveEndpoint(cursor);
      const stripeAccount = await resolveStripeAccountId(
        client,
        nonprofitId,
        connectorId,
        deps.stripeAccountId,
      );
      const stripe = deps.stripe ?? (getStripe() as unknown as StripeSdkLike);
      const acctOpts = stripeAccount ? { stripeAccount } : undefined;

      const listFn = (params: StripeListParams) => {
        if (endpoint === 'customers') return stripe.customers.list(params, acctOpts);
        if (endpoint === 'payment_intents') return stripe.paymentIntents.list(params, acctOpts);
        return stripe.payouts.list(params, acctOpts);
      };

      let pageResult;
      try {
        pageResult = await fetchStripeListPage({
          list: listFn,
          startingAfter: cursor.cursor ?? undefined,
          pageSize: deps.pageSize,
          sleep,
          now,
          maxInlineWaitMs,
          onRateLimitExceedsSlice: (ms) => new RateLimitRetryError('stripe', ms),
        });
      } catch (err) {
        if (err instanceof RateLimitRetryError || err instanceof ConnectorAuthError) throw err;
        const statusCode = (err as { statusCode?: unknown })?.statusCode;
        if (statusCode === 401 || statusCode === 403) {
          throw new ConnectorAuthError(
            'stripe',
            statusCode,
            err instanceof Error ? err.message : String(err),
          );
        }
        throw err;
      }

      const constituents: CanonicalConstituent[] = [];
      const gifts: CanonicalGift[] = [];
      const transactions: CanonicalFinancialTransaction[] = [];
      const quarantined: QuarantinedRecord[] = [];
      let amountDelta = 0;

      for (let i = 0; i < pageResult.items.length; i += 1) {
        const raw = pageResult.items[i];
        if (!raw?.id || typeof raw.id !== 'string') {
          quarantined.push({
            external_id: `stripe_${endpoint}_${i}`,
            phase: endpoint,
            message: `Stripe ${endpoint} item missing id`,
          });
          continue;
        }
        if (endpoint === 'customers') {
          const mapped = mapRecord(stripeSpec.entities.constituent, raw);
          constituents.push(toConstituent(mapped, raw));
        } else if (endpoint === 'payment_intents') {
          const mapped = mapRecord(stripeSpec.entities.gift, raw);
          const createdIso = epochSecondsToIso(raw.created, nowIso);
          const gift = toGift(
            { ...mapped, received_date: createdIso, created_at: createdIso },
            raw,
          );
          gifts.push(gift);
          amountDelta += Number.isFinite(gift.amount) ? gift.amount : 0;
        } else {
          const cents = Number(raw.amount ?? 0);
          if (!Number.isFinite(cents)) {
            quarantined.push({
              external_id: raw.id,
              phase: 'payouts',
              message: 'Stripe payout has non-numeric amount',
            });
            continue;
          }
          const dollars = Math.round(Math.abs(cents)) / 100;
          amountDelta += dollars;
          transactions.push({
            external_id: `stripe_payout_${raw.id}`,
            posted_at: epochSecondsToIso(raw.arrival_date ?? raw.created, nowIso),
            amount: dollars,
            entry_type: 'deposit',
            account_name: 'Stripe Payouts',
            currency: typeof raw.currency === 'string' ? raw.currency.toUpperCase() : 'USD',
            memo:
              typeof raw.description === 'string' && raw.description.trim()
                ? raw.description.trim()
                : `Stripe payout ${raw.id}`,
            reference: raw.id,
            source_updated_at: epochSecondsToIso(raw.created, nowIso),
            source_record: raw,
          });
        }
      }

      const ctx: RowContext = { nonprofitId, connectorId, runId, now: nowIso };
      const { result } = await writeSpecDrivenRows({
        supabase: client,
        provider: 'stripe',
        source: 'stripe',
        ctx,
        constituents,
        gifts,
        grants: [],
        accounts: [],
        transactions,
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
      if (typeof synced.transactions === 'number' && synced.transactions > 0) {
        countsDelta.transactions = synced.transactions;
      }

      let nextCursor: ImportCursor | null = null;
      if (pageResult.hasMore && pageResult.nextCursor) {
        nextCursor = {
          phase: endpoint as ImportPhase,
          endpointIndex,
          endpointKey: endpoint,
          page: cursor.page + 1,
          cursor: pageResult.nextCursor,
        };
      } else if (endpointIndex + 1 < STRIPE_SLICE_ENDPOINTS.length) {
        const nextEp = STRIPE_SLICE_ENDPOINTS[endpointIndex + 1];
        nextCursor = {
          phase: nextEp as ImportPhase,
          endpointIndex: endpointIndex + 1,
          endpointKey: nextEp,
          page: 0,
          cursor: null,
        };
      }

      return { nextCursor, countsDelta, amountDelta, quarantined };
    },
  };
}
