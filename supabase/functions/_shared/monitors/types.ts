/**
 * Parameterized tenant monitors (`phil_monitors`): canonical types (Edge / Deno).
 *
 * Domain governance contract: a monitor watches a bounded `MonitorSourceStream`
 * with a non-Turing-complete `MonitorPredicate` AST, optional TTL (`expiresAt`),
 * and configurable burst coalescing (`coalesceWindowSeconds` in `0..86400`).
 *
 * Types and constants only. Zero `any`, zero `eval`, zero dashes.
 */

export type MonitorTaskLevel = 'suggest' | 'approve' | 'auto';

export type MonitorSourceStream =
  'trail' | 'inbound_email' | 'inbound_sms' | 'connector_sync' | 'case_verification' | 'schedule';

export const MONITOR_SOURCE_STREAMS: readonly MonitorSourceStream[] = [
  'trail',
  'inbound_email',
  'inbound_sms',
  'connector_sync',
  'case_verification',
  'schedule',
];

export type MonitorLeafOperator =
  'eq' | 'neq' | 'in' | 'gte' | 'lte' | 'contains_ci' | 'sender_domain_eq' | 'days_until_lte';

export const MONITOR_LEAF_OPERATORS: readonly MonitorLeafOperator[] = [
  'eq',
  'neq',
  'in',
  'gte',
  'lte',
  'contains_ci',
  'sender_domain_eq',
  'days_until_lte',
];

export type MonitorScalar = string | number | boolean;

export type MonitorLeafPredicate =
  | {
      readonly field: string;
      readonly op: 'eq' | 'neq';
      readonly value: MonitorScalar | null;
    }
  | {
      readonly field: string;
      readonly op: 'in';
      readonly value: readonly MonitorScalar[];
    }
  | {
      readonly field: string;
      readonly op: 'gte' | 'lte';
      readonly value: number | string;
    }
  | {
      readonly field: string;
      readonly op: 'contains_ci' | 'sender_domain_eq';
      readonly value: string;
    }
  | {
      readonly field: string;
      readonly op: 'days_until_lte';
      readonly value: number;
    };

export interface MonitorAllPredicate {
  readonly all: readonly MonitorPredicate[];
}

export interface MonitorAnyPredicate {
  readonly any: readonly MonitorPredicate[];
}

export type MonitorPredicate = MonitorLeafPredicate | MonitorAllPredicate | MonitorAnyPredicate;

export type MonitorStatus = 'staged' | 'active' | 'paused' | 'expired' | 'retired';

export const MONITOR_STATUSES: readonly MonitorStatus[] = [
  'staged',
  'active',
  'paused',
  'expired',
  'retired',
];

export interface MonitorSpecInput {
  readonly sourceStream: MonitorSourceStream;
  readonly predicate: MonitorPredicate;
  readonly coalesceWindowSeconds?: number;
  readonly expiresAt?: string | null;
  readonly title?: string;
  readonly instructions?: string;
  readonly level?: MonitorTaskLevel;
  readonly allowedActions?: readonly string[];
  readonly installId?: string | null;
}

export interface ValidatedMonitorSpec {
  readonly sourceStream: MonitorSourceStream;
  readonly predicate: MonitorPredicate;
  readonly coalesceWindowSeconds: number;
  readonly expiresAt: string | null;
  readonly title?: string;
  readonly instructions?: string;
  readonly level: MonitorTaskLevel;
  readonly allowedActions: readonly string[];
  readonly installId: string | null;
}

export interface MonitorValidationIssue {
  readonly code: string;
  readonly path: string;
  readonly message: string;
}

export type ParseMonitorSpecResult =
  | { readonly ok: true; readonly spec: ValidatedMonitorSpec }
  | { readonly ok: false; readonly issues: readonly MonitorValidationIssue[] };

/** One active or historical row from `phil_monitors`, read through the watcher store seam. */
export interface PhilMonitorRow {
  readonly id: string;
  readonly nonprofitId: string;
  readonly installId: string | null;
  readonly createdBy: string;
  readonly title: string;
  readonly instructions: string;
  readonly status: MonitorStatus;
  readonly level: MonitorTaskLevel;
  readonly sourceStream: MonitorSourceStream;
  readonly predicate: MonitorPredicate;
  readonly coalesceWindowSeconds: number;
  readonly expiresAt: string | null;
  readonly allowedActions?: readonly string[];
  readonly createdAt?: string;
}

/** Normalized event or date-scan envelope evaluated against `PhilMonitorRow`. */
export interface MonitorEventEnvelope {
  readonly id: string;
  readonly kind: 'trail' | 'scan' | 'direct';
  readonly sourceStream?: MonitorSourceStream;
  readonly clock?: number;
  readonly occurredAt: string;
  readonly dueAt?: string;
  readonly eventType: string;
  readonly aggregateType: string;
  readonly aggregateId: string;
  readonly payload: Readonly<Record<string, unknown>>;
}

export interface PlannedMonitorRun {
  readonly monitor: PhilMonitorRow;
  readonly idempotencyKey: string;
  readonly windowStart: Date | null;
  readonly windowEnd: Date | null;
  readonly scheduledFor: Date;
  readonly runAfter: Date;
  readonly first: MonitorEventEnvelope;
  readonly lastClock?: number;
  readonly count: number;
  readonly matchedEventIds: readonly string[];
}
