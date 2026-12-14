/**
 * What a browser task needs from the world (cell G4). The live versions are in
 * store.ts and vault.ts; tests pass fakes. No `any`, no em dashes.
 */

import type { GovernedDraftInsert } from './governed.ts';
import type {
  BrowserTableIngestInput,
  BrowserTableIngestSummary,
} from './ingestExtractedTables.ts';
import type { MemoryCandidateInsert } from './memory.ts';
import type { BrowserNotice } from './notices.ts';
import type { BrowserWorkItemInsert, RouteResolution } from './records.ts';
import type { RunnerCall } from './runnerClient.ts';
import type {
  ApproverRole,
  PortalCredential,
  PortalRow,
  SiteRow,
  StepInsertRow,
  WorkItemRow,
} from './types.ts';

export type DraftSettlement =
  | {
      status: 'executed';
      executedAt: string;
      receiptHash: string;
      remoteReferenceId: string;
      acknowledgement: Record<string, unknown>;
    }
  | { status: 'failed'; reason: string };

/** Reads and writes over the service-role client. Every read is scoped to the job's org. */
export interface BrowserTaskStore {
  loadSite(nonprofitId: string, siteId: string): Promise<SiteRow | null>;
  loadPortal(portalKey: string): Promise<PortalRow | null>;
  loadWorkItem(nonprofitId: string, id: string): Promise<WorkItemRow | null>;
  /** Insert under the given id; 'exists' when a retry already wrote it. */
  insertWorkItem(row: BrowserWorkItemInsert): Promise<'created' | 'exists'>;
  /** approved -> executed on the draft item (emits phil_work_item.executed to the outbox). */
  markDraftExecuted(
    nonprofitId: string,
    id: string,
    executedAt: string,
    note: string,
  ): Promise<void>;
  /** Append only: insert, skipping a (session_id, step_no) already stored. Returns rows sent. */
  insertSteps(rows: StepInsertRow[]): Promise<number>;
  /** Insert, or return the row already stored under (nonprofit_id, idempotency_key). */
  recordDraftAction(row: GovernedDraftInsert): Promise<{ id: string; status: string }>;
  /** approved -> executed (with receipt) or failed. Conditional on status = approved. */
  settleDraftAction(id: string, settlement: DraftSettlement): Promise<void>;
  /** Insert candidates; a duplicate fingerprint is skipped. Returns how many were written. */
  insertMemoryCandidates(rows: MemoryCandidateInsert[]): Promise<number>;
  /** One inbox row (idempotent on its dedupe key). Returns its id, or null. */
  insertNotice(nonprofitId: string, notice: BrowserNotice): Promise<string | null>;
}

export type CredentialResult =
  { ok: true; credential: PortalCredential } | { ok: false; code: 'credential_unavailable' };

export interface BrowserTaskDeps {
  /** PHIL_BROWSER_JOBS_ENABLED, default off. */
  enabled: () => boolean;
  store: BrowserTaskStore;
  /** The named approver for this org and role (philApproverResolver.ts). */
  resolveRoute(input: {
    nonprofitId: string;
    requestedBy: string;
    approverRole: ApproverRole;
    now: Date;
  }): Promise<RouteResolution>;
  /** One unit of plan usage (claim_agent_credit). */
  meter(input: { nonprofitId: string; actorId: string }): Promise<{ allowed: boolean }>;
  /** The portal sign-in from the connector vault. Throws only on a transient read failure. */
  resolveCredential(input: {
    nonprofitId: string;
    credentialRef: string;
    portal: PortalRow;
  }): Promise<CredentialResult>;
  runner: RunnerCall;
  /** Queue text or email for a notice that needs the person (PHIL_NOTIFY). Never throws. */
  deliverNotice(nonprofitId: string, userId: string, noticeId: string): Promise<void>;
  /** Fan out extracted HTML tables into canonical Postgres records. Optional for minimal test fakes. */
  ingestTables?: (input: BrowserTableIngestInput) => Promise<BrowserTableIngestSummary>;
  newSessionId: () => string;
  /** A stable uuid for a key, so a retried job never writes a second item. */
  itemIdFor: (key: string) => Promise<string>;
  /** sha-256 hex of a stable JSON form. */
  hash: (value: unknown) => Promise<string>;
  /** Structured log: codes and counts only. */
  log: (event: string, fields: Record<string, string | number | boolean | null>) => void;
}
