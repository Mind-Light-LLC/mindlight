/**
 * Start a chunked `connector_import` worker chain (`kindful` | `salesforce` | `monday`).
 *
 * Preserves `startKindfulImport` and `KINDFUL_IMPORT_STATEMENT` verbatim while
 * generalizing `startConnectorImport` across all supported chunked providers.
 * No `any`, no em dashes.
 */

import { isMirroredFinancialProvider } from './custodyPolicy.ts';
import { CONNECTOR_NAMES, connectorDisplayName } from './statusSentence.ts';
import { type ImportConnector, initialPhaseForConnector, parseImportPayload } from './types.ts';

export const KINDFUL_IMPORT_STATEMENT =
  'I will import your Kindful donors and gifts, and tell you when they are in.';

/** Long enough for the promise write, short enough that a crashed follow-up still runs. */
export const IMPORT_HOLD_MS = 20_000;

export function connectorImportStatement(provider: ImportConnector): string {
  if (provider === 'kindful') return KINDFUL_IMPORT_STATEMENT;
  if (provider === 'monday') {
    return 'I will import your Monday.com grant and contact boards, and tell you when they are in.';
  }
  const label = CONNECTOR_NAMES[provider] ?? connectorDisplayName(provider);
  if (isMirroredFinancialProvider(provider)) {
    return `I will sync your ${label} accounts and transactions, and tell you when they are in.`;
  }
  if (provider === 'submittable' || provider === 'airtable') {
    return `I will import your ${label} grant applications, and tell you when they are in.`;
  }
  return `I will import your ${label} donors, campaigns, and gifts, and tell you when they are in.`;
}

export interface KindfulConnectorRef {
  id: string;
  enabled: boolean;
}

export interface StartKindfulImportDb {
  findKindfulConnector(nonprofitId: string): Promise<KindfulConnectorRef | null>;
  insertImportJob(input: {
    nonprofitId: string;
    userId: string;
    idempotencyKey: string;
    payload: Record<string, unknown>;
    runAfter: string;
  }): Promise<{ id: string } | { duplicate: true } | { failed: string }>;
  releaseImportJob(input: {
    jobId: string;
    nonprofitId: string;
    payload: Record<string, unknown>;
    runAfter: string;
  }): Promise<boolean>;
}

export interface StartConnectorImportDb extends StartKindfulImportDb {
  findConnector(
    nonprofitId: string,
    provider: ImportConnector,
  ): Promise<KindfulConnectorRef | null>;
  openInitialSyncRun?(input: {
    nonprofitId: string;
    connectorId: string;
    provider: ImportConnector;
    rootJobKey: string;
    sourceTotals?: Record<string, number>;
  }): Promise<string>;
}

export interface StartKindfulLedger {
  record(input: {
    nonprofitId: string;
    userId: string;
    statement: string;
    kind: string;
    ownerJobId: string;
    threadId: string | null;
  }): Promise<{ id: string }>;
}

export interface StartKindfulImportInput {
  nonprofitId: string;
  userId: string;
  threadId?: string | null;
  now?: Date;
}

export interface StartConnectorImportInput extends StartKindfulImportInput {
  provider: ImportConnector;
  sourceTotals?: Record<string, number>;
  forceOverwrite?: boolean;
  isScheduledSweep?: boolean;
}

export type StartKindfulImportResult =
  | {
      ok: true;
      jobId: string | null;
      alreadyQueued: boolean;
      promiseId: string | null;
      promiseRecorded: boolean;
    }
  | { ok: false; reason: 'not_connected' | 'queue_failed' };

export type StartConnectorImportResult =
  | {
      ok: true;
      jobId: string | null;
      runId: string | null;
      status: 'syncing';
      alreadyQueued: boolean;
      promiseId: string | null;
      promiseRecorded: boolean;
      sourceTotals: Record<string, number>;
    }
  | { ok: false; reason: 'not_connected' | 'queue_failed' };

/** The first Kindful job's payload. No cursor and no sync run: those belong to continuations. */
export function kindfulImportPayload(
  userId: string,
  threadId: string | null,
): Record<string, unknown> {
  return connectorImportPayload('kindful', userId, threadId);
}

export function connectorImportPayload(
  provider: ImportConnector,
  userId: string,
  threadId: string | null,
  options: {
    syncRunId?: string | null;
    sourceTotals?: Record<string, number>;
    forceOverwrite?: boolean;
    isScheduledSweep?: boolean;
  } = {},
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    connector: provider,
    requestedBy: userId,
  };
  if (threadId) payload.threadId = threadId;
  if (options.sourceTotals && Object.keys(options.sourceTotals).length > 0) {
    payload.sourceTotals = options.sourceTotals;
  }
  if (options.forceOverwrite === true) payload.forceOverwrite = true;
  if (options.isScheduledSweep === true) payload.isScheduledSweep = true;
  if (options.syncRunId) {
    payload.syncRunId = options.syncRunId;
    payload.cursor = {
      phase: initialPhaseForConnector(provider),
      page: 0,
      cursor: null,
      sliceIndex: 0,
    };
  }
  return payload;
}

export async function startKindfulImport(
  db: StartKindfulImportDb,
  ledger: StartKindfulLedger,
  input: StartKindfulImportInput,
): Promise<StartKindfulImportResult> {
  const now = input.now ?? new Date();
  const threadId = input.threadId?.trim() ? input.threadId.trim() : null;
  const connector = await db.findKindfulConnector(input.nonprofitId);
  if (!connector || !connector.enabled) return { ok: false, reason: 'not_connected' };

  const payload = kindfulImportPayload(input.userId, threadId);
  if (!parseImportPayload(payload)) return { ok: false, reason: 'queue_failed' };

  const inserted = await db.insertImportJob({
    nonprofitId: input.nonprofitId,
    userId: input.userId,
    idempotencyKey: `kindful-import:${connector.id}:${now.toISOString()}`,
    payload,
    runAfter: new Date(now.getTime() + IMPORT_HOLD_MS).toISOString(),
  });
  if ('failed' in inserted) return { ok: false, reason: 'queue_failed' };
  if ('duplicate' in inserted) {
    return {
      ok: true,
      jobId: null,
      alreadyQueued: true,
      promiseId: null,
      promiseRecorded: false,
    };
  }

  let promiseId: string | null = null;
  try {
    const promise = await ledger.record({
      nonprofitId: input.nonprofitId,
      userId: input.userId,
      statement: KINDFUL_IMPORT_STATEMENT,
      kind: 'connector_import',
      ownerJobId: inserted.id,
      threadId,
    });
    promiseId = promise.id;
  } catch {
    promiseId = null;
  }

  const releasedPayload = promiseId ? { ...payload, promiseId } : payload;
  await db.releaseImportJob({
    jobId: inserted.id,
    nonprofitId: input.nonprofitId,
    payload: releasedPayload,
    runAfter: now.toISOString(),
  });

  return {
    ok: true,
    jobId: inserted.id,
    alreadyQueued: false,
    promiseId,
    promiseRecorded: promiseId !== null,
  };
}

export async function startConnectorImport(
  db: StartConnectorImportDb,
  ledger: StartKindfulLedger,
  input: StartConnectorImportInput,
): Promise<StartConnectorImportResult> {
  const now = input.now ?? new Date();
  const threadId = input.threadId?.trim() ? input.threadId.trim() : null;
  const connector = await db.findConnector(input.nonprofitId, input.provider);
  if (!connector || !connector.enabled) return { ok: false, reason: 'not_connected' };

  const sourceTotals = input.sourceTotals ?? {};
  const idempotencyKey = `${input.provider}-import:${connector.id}:${now.toISOString()}`;
  const runId = db.openInitialSyncRun
    ? await db.openInitialSyncRun({
        nonprofitId: input.nonprofitId,
        connectorId: connector.id,
        provider: input.provider,
        rootJobKey: idempotencyKey,
        sourceTotals,
      })
    : null;

  const payload = connectorImportPayload(input.provider, input.userId, threadId, {
    syncRunId: runId,
    sourceTotals,
    forceOverwrite: input.forceOverwrite,
    isScheduledSweep: input.isScheduledSweep,
  });
  if (!parseImportPayload(payload)) return { ok: false, reason: 'queue_failed' };

  const inserted = await db.insertImportJob({
    nonprofitId: input.nonprofitId,
    userId: input.userId,
    idempotencyKey,
    payload,
    runAfter: new Date(now.getTime() + IMPORT_HOLD_MS).toISOString(),
  });
  if ('failed' in inserted) return { ok: false, reason: 'queue_failed' };
  if ('duplicate' in inserted) {
    return {
      ok: true,
      jobId: null,
      runId,
      status: 'syncing',
      alreadyQueued: true,
      promiseId: null,
      promiseRecorded: false,
      sourceTotals,
    };
  }

  let promiseId: string | null = null;
  try {
    const promise = await ledger.record({
      nonprofitId: input.nonprofitId,
      userId: input.userId,
      statement: connectorImportStatement(input.provider),
      kind: 'connector_import',
      ownerJobId: inserted.id,
      threadId,
    });
    promiseId = promise.id;
  } catch {
    promiseId = null;
  }

  const releasedPayload = {
    ...payload,
    rootJobId: inserted.id,
    ...(promiseId ? { promiseId } : {}),
  };
  await db.releaseImportJob({
    jobId: inserted.id,
    nonprofitId: input.nonprofitId,
    payload: releasedPayload,
    runAfter: now.toISOString(),
  });

  return {
    ok: true,
    jobId: inserted.id,
    runId,
    status: 'syncing',
    alreadyQueued: false,
    promiseId,
    promiseRecorded: promiseId !== null,
    sourceTotals,
  };
}
