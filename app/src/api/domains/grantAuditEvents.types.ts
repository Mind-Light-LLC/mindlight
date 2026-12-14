/**
 * The typed audit-event contract plus a tolerant normalizer.
 *
 * An audit event is one append-only row recording a governed action on a grant
 * application: what happened (event_type), a plain-language summary line, who acted
 * (actor_id, or null for a system or parser-driven event), and optional jsonb
 * provenance (method, counts, parser or model version). Rows live in the
 * loosely-typed table `grant_audit_events`; the per-application feed is DERIVED by
 * reading this log newest-first, not computed here.
 *
 * `readAuditEvent` mirrors `readApprovalEvent`: it never throws, tolerates shape
 * drift from an older or future writer, coerces an unknown `event_type` to the
 * catch-all `edit` default, normalizes a malformed `detail` to null, preserves a
 * null `actor_id` (system events keep their row), and drops a row that is not an
 * object or is missing its `application_id` or `summary`. No `any`, no em dashes.
 */

/** Audit event type. An unknown value coerces to the catch-all `edit`. */
export type AuditEventType = 'ingestion' | 'eligibility' | 'draft' | 'approval' | 'export' | 'edit';

const EVENT_TYPE_VALUES: ReadonlySet<string> = new Set<AuditEventType>([
  'ingestion',
  'eligibility',
  'draft',
  'approval',
  'export',
  'edit',
]);

/** One normalized audit-event row (read shape). */
export interface AuditEvent {
  id: string;
  applicationId: string;
  /** Unknown value coerced to 'edit' (the least-privileged, catch-all bucket). */
  eventType: AuditEventType;
  summary: string;
  /** null when the stored actor was null (system event) or absent. */
  actorId: string | null;
  /** Normalized to a plain object or null; malformed jsonb coerces to null. */
  detail: Record<string, unknown> | null;
  orderIndex: number;
  createdAt: string;
}

/**
 * Insert shape written by the emit paths. `id`, `created_at`, `updated_at` are
 * DB-defaulted and `tenant_id` is a generated column, so none is supplied here.
 * Keys are the on-disk snake_case column names.
 */
export interface AuditEventInsert {
  application_id: string;
  nonprofit_id: string;
  event_type: AuditEventType;
  summary: string;
  actor_id?: string | null;
  detail?: Record<string, unknown> | null;
  order_index?: number;
}

/** True for a non-null object (arrays included; callers narrow further). */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** String field, or a fallback when absent or not a string. */
function readString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

/** Coerce a value to a known event type, defaulting to the catch-all 'edit'. */
function readEventType(value: unknown): AuditEventType {
  return typeof value === 'string' && EVENT_TYPE_VALUES.has(value)
    ? (value as AuditEventType)
    : 'edit';
}

/**
 * Normalize a raw `detail` value to a plain object or null. A non-object, an array,
 * a string, or a number all coerce to null (the panel then omits the provenance
 * line) rather than surfacing a malformed shape.
 */
function readDetail(value: unknown): Record<string, unknown> | null {
  if (!isObject(value) || Array.isArray(value)) return null;
  return value;
}

/**
 * Tolerant reader for one `grant_audit_events` row. Returns null (dropped by the
 * caller) when the entry is not an object, or when its `application_id` or its
 * `summary` is empty, so shape drift never surfaces an unrenderable row. A null
 * `actor_id` is preserved (system events keep their row). Never throws.
 */
export function readAuditEvent(value: unknown): AuditEvent | null {
  if (!isObject(value) || Array.isArray(value)) return null;

  const applicationId = readString(value.application_id ?? value.applicationId).trim();
  if (applicationId.length === 0) return null;

  const summary = readString(value.summary).trim();
  if (summary.length === 0) return null;

  const rawActor = value.actor_id ?? value.actorId;
  const actorId =
    typeof rawActor === 'string' && rawActor.trim().length > 0 ? rawActor.trim() : null;

  const orderIndexRaw = value.order_index ?? value.orderIndex;
  const orderIndex =
    typeof orderIndexRaw === 'number' && Number.isFinite(orderIndexRaw) ? orderIndexRaw : 0;

  return {
    id: readString(value.id),
    applicationId,
    eventType: readEventType(value.event_type ?? value.eventType),
    summary,
    actorId,
    detail: readDetail(value.detail),
    orderIndex,
    createdAt: readString(value.created_at ?? value.createdAt),
  };
}

/**
 * Tolerant reader for an array of rows. Returns [] for null / non-array input and
 * drops any entry the single-row reader rejects. Never throws.
 */
export function readAuditEvents(value: unknown): AuditEvent[] {
  if (!Array.isArray(value)) return [];
  const rows: AuditEvent[] = [];
  for (const entry of value) {
    const row = readAuditEvent(entry);
    if (row) rows.push(row);
  }
  return rows;
}
