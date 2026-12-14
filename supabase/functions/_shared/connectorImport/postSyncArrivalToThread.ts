/**
 * Posts an idempotent arrival or delta summary into the user's shared Phil
 * thread (`phil_thread_messages`) via `deliverToThread` whenever a connector
 * sync or canonical export intake completes, or when a scheduled sweep
 * encounters an upstream error or an `adopted`-custody delta.
 *
 * Routine scheduled sweeps (`isScheduledSweep: true` with no error and no
 * staged adopted delta) stay silent so Phil never spams the user's stream on
 * 15-minute background ticks.
 *
 * Strict Deno TS. No `any`. No em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import {
  createPhilSendOutboxFromEnv,
  deliverToThread,
  type PhilSendOutboxStore,
  type SendToUserMessage,
  type ThreadDeliveryReceipt,
} from '../philV3/sendToUser/mod.ts';
import { createThreadStore, supabaseThreadRows, type ThreadStore } from '../philV3/thread/mod.ts';
import { CONNECTOR_NAMES, connectorDisplayName } from './statusSentence.ts';

export interface ConnectorSyncThreadPostInput {
  nonprofitId: string;
  userId: string | null | undefined;
  provider: string;
  runId: string | null;
  syncedTotals?: Record<string, number> | null;
  reconciledAmount?: number | null;
  stagedAdoptedDeltas?: number | null;
  error?: string | null;
  customSummary?: string | null;
  isScheduledSweep?: boolean;
}

export interface ConnectorSyncThreadPostDeps {
  supabase?: SupabaseClient;
  threadStore?: ThreadStore;
  outbox?: PhilSendOutboxStore | null;
}

function formatDollar(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return Number.isInteger(rounded)
    ? `$${rounded.toLocaleString('en-US')}`
    : `$${rounded.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatTotalsClause(totals?: Record<string, number> | null): string {
  if (!totals) return '';
  const entries = Object.entries(totals).filter(
    ([k, v]) =>
      !k.toLowerCase().endsWith('_amount') && typeof v === 'number' && Number.isFinite(v) && v > 0,
  );
  if (entries.length === 0) return '';
  const parts = entries.map(([k, v]) => {
    const count = Math.floor(v);
    const rawNoun = k.replace(/_/g, ' ');
    const noun =
      count === 1 && rawNoun.endsWith('s') && !rawNoun.endsWith('ss')
        ? rawNoun.slice(0, -1)
        : rawNoun;
    return `${count.toLocaleString('en-US')} ${noun}`;
  });
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`;
}

export function formatConnectorArrivalMessage(input: ConnectorSyncThreadPostInput): string {
  const slug = input.provider.trim().toLowerCase();
  const label = CONNECTOR_NAMES[slug] ?? connectorDisplayName(slug);

  if (input.customSummary && input.customSummary.trim()) {
    return input.customSummary.trim();
  }
  if (input.error && input.error.trim()) {
    return `${label} sync needs attention: ${input.error.trim().slice(0, 220)}. Reconnect or check credentials to resume updates.`;
  }
  if (typeof input.stagedAdoptedDeltas === 'number' && input.stagedAdoptedDeltas > 0) {
    return `${label} reported ${input.stagedAdoptedDeltas.toLocaleString('en-US')} upstream record change(s) while Mind Light holds primary custody. Review staged deltas before merging.`;
  }

  const clause = formatTotalsClause(input.syncedTotals);
  const amtClause =
    typeof input.reconciledAmount === 'number' &&
    Number.isFinite(input.reconciledAmount) &&
    input.reconciledAmount > 0
      ? ` (${formatDollar(input.reconciledAmount)})`
      : '';

  if (!clause) {
    return `${label} connected. Initial check completed with 0 new records synced. I will cite ${label} directly as records arrive.`;
  }
  return `${label} connected and synced ${clause}${amtClause} into your governed record. You can ask me directly about anything from ${label}.`;
}

export async function postConnectorSyncArrivalToThread(
  input: ConnectorSyncThreadPostInput,
  deps: ConnectorSyncThreadPostDeps = {},
): Promise<ThreadDeliveryReceipt | null> {
  const nonprofitId = input.nonprofitId?.trim() ?? '';
  const userId = input.userId?.trim() ?? '';
  const provider = input.provider?.trim().toLowerCase() ?? '';
  if (!nonprofitId || !userId || !provider) return null;

  const hasError = Boolean(input.error && input.error.trim());
  const hasAdoptedDelta =
    typeof input.stagedAdoptedDeltas === 'number' && input.stagedAdoptedDeltas > 0;

  if (input.isScheduledSweep === true && !hasError && !hasAdoptedDelta) {
    return null;
  }

  const store =
    deps.threadStore ??
    (deps.supabase ? createThreadStore(supabaseThreadRows(deps.supabase)) : null);
  if (!store) return null;

  const text = formatConnectorArrivalMessage(input);
  const message: SendToUserMessage = {
    text,
    blocks: [],
    channels: ['inbox'],
    expects: 'none',
    choices: null,
    workItemId: null,
    secureInput: null,
    endsTurn: false,
  };

  const kindTag = hasError ? 'error' : hasAdoptedDelta ? 'delta' : 'arrival';
  const runKey = (input.runId?.trim() || new Date().toISOString().slice(0, 13)).slice(0, 120);
  const idempotencyKey = `sync:${provider}:${runKey}:${kindTag}`.slice(0, 200);

  try {
    return await deliverToThread({
      store,
      owner: { userId, nonprofitId },
      message,
      idempotencyKey,
      channel: 'job',
      outbox: deps.outbox !== undefined ? deps.outbox : createPhilSendOutboxFromEnv(),
    });
  } catch (err) {
    console.warn(
      '[connector-thread-post] failed to post arrival to thread',
      err instanceof Error ? err.message : String(err),
    );
    return null;
  }
}

export function createLiveConnectorSyncThreadPoster(
  client: SupabaseClient,
): (input: ConnectorSyncThreadPostInput) => Promise<void> {
  const threadStore = createThreadStore(supabaseThreadRows(client));
  const outbox = createPhilSendOutboxFromEnv();
  return async (input) => {
    await postConnectorSyncArrivalToThread(input, { threadStore, outbox });
  };
}
