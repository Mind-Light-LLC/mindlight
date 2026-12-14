/**
 * The connector WRITE contract: pushing a record OUT to a nonprofit's system of
 * record, as opposed to `connectorContract.ts`, which only describes pulling
 * data in.
 *
 * The asymmetry this closes is real and it is not just a missing method. A sync
 * that goes wrong writes a wrong number into OUR database, where we can re-run
 * it. A write that goes wrong puts a duplicate gift in a nonprofit's CRM or a
 * bill in their ledger, which their finance staff has to find and reverse by
 * hand. So the write path is built as plan-then-commit rather than call-then-
 * hope: every request produces a `ConnectorWritePlan` first, the plan states
 * exactly what would be sent, and nothing leaves this system until a caller
 * confirms that plan.
 *
 * See `connectorWriteGovernance.ts` for the rules and `connectorWriteDispatch.ts`
 * for the one place that turns a confirmed plan into a provider call.
 */

/** Canonical write operations. A provider supports a SUBSET of these, never all. */
export type ConnectorWriteOperation =
  'create_constituent' | 'record_gift' | 'create_opportunity' | 'create_bill';

export const CONNECTOR_WRITE_OPERATIONS: ConnectorWriteOperation[] = [
  'create_constituent',
  'record_gift',
  'create_opportunity',
  'create_bill',
];

/** A caller request; confirmation does not replace upstream authority checks. */
export interface ConnectorWriteRequest {
  nonprofitId: string;
  provider: string;
  operation: string;
  payload: Record<string, unknown>;
  /** Stable logical-operation key for QuickBooks; required when confirming a bill. */
  idempotencyKey?: string | null;
  confirm?: boolean;
}

/**
 * A stated reason the write cannot proceed. Refusals are structured rather than
 * thrown so a caller (or Phil) can tell "you are not connected to Bloomerang"
 * apart from "Bloomerang cannot do this" apart from "this payload is wrong",
 * and say something useful about each.
 */
export interface ConnectorWriteRefusal {
  code:
    | 'provider_unknown'
    | 'operation_unknown'
    | 'write_not_supported'
    | 'write_not_implemented'
    | 'connector_missing'
    | 'connector_not_connected'
    | 'connector_disabled'
    | 'operation_identity_required'
    | 'payload_invalid';
  message: string;
  field?: string;
}

/** The exact HTTP call the plan would make, minus the host and the credential. */
export interface ConnectorWriteEnvelope {
  method: 'POST' | 'PATCH' | 'PUT';
  path: string;
  body: Record<string, unknown>;
}

export interface ConnectorWritePlan {
  provider: string;
  operation: string;
  /** 'dry_run' until a caller confirms an allowed plan. */
  mode: 'dry_run' | 'live';
  allowed: boolean;
  refusals: ConnectorWriteRefusal[];
  warnings: string[];
  /** QuickBooks operation identity. Other providers may use a content fingerprint. */
  idempotencyKey: string;
  /** The caller's payload after coercion and defaulting. What was validated. */
  normalizedPayload: Record<string, unknown>;
  /** Human-readable one-liner: "record a $250.00 gift in Bloomerang". */
  summary: string;
  /** Null when the plan is refused, because there is nothing to send. */
  envelope: ConnectorWriteEnvelope | null;
}

/** What an adapter returns after a successful provider call. */
export interface ConnectorWriteExternalRef {
  externalId: string | null;
  externalUrl?: string | null;
  raw?: Record<string, unknown> | null;
}

export interface ConnectorWriteResult {
  provider: string;
  operation: string;
  mode: 'dry_run' | 'live';
  /**
   * planned  - dry run, nothing was sent, the plan is the product
   * refused  - governance said no, nothing was sent
   * written  - the provider accepted it
   * failed   - we sent it and the provider rejected it, or the call threw
   */
  status: 'planned' | 'refused' | 'written' | 'failed';
  plan: ConnectorWritePlan;
  externalId: string | null;
  externalUrl: string | null;
  error: string | null;
}

/**
 * The optional half of the adapter surface. An adapter that does not implement
 * this cannot write, and `connectorWriteDispatch` refuses with
 * `write_not_implemented` rather than pretending.
 *
 * The plan handed here is always allowed and always mode 'live'. An adapter must
 * NOT re-decide whether the write is permitted; it turns the envelope into an
 * authenticated call and reports what came back.
 */
export interface ConnectorWriteCapableAdapter {
  writeRecord(
    plan: ConnectorWritePlan,
    connector: Record<string, unknown>,
  ): Promise<ConnectorWriteExternalRef>;
}
