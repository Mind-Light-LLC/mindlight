/**
 * Governance for connector write-out: what a payload must contain, whether this
 * provider can do this operation at all, and what the resulting call would be.
 *
 * No network or database I/O. Unconfirmed QuickBooks previews mint operation
 * identities; confirmed plans reuse the caller's explicit operation key.
 *
 * The reachability half (who may call, and what proves it) is enforced in
 * `integration-api/index.ts` by `requireNonprofitMembership`, not here.
 */
import {
  type ConnectorWritePlan,
  type ConnectorWriteRefusal,
  CONNECTOR_WRITE_OPERATIONS,
} from './connectorWriteContract.ts';
import { normalizeProviderKey } from './connectorGovernance.ts';
import { PROVIDER_DEFINITIONS } from './connectorRegistry.ts';
import { buildWriteEnvelope, type WriteMapperContext } from './adapters/mappers/writeMappers.ts';
import { deriveQuickBooksRequestId } from './adapters/quickbooks/requestId.ts';

/**
 * Connector statuses a write may run from. Narrower than the read side on
 * purpose: QuickBooks syncs from 'failed' because a failed READ should not lock
 * an org out of its own books, but a connector we last saw erroring is not
 * something to push a bill through.
 */
const WRITABLE_STATUSES = new Set(['connected', 'syncing']);

/** An amount above this is legal but gets a warning attached to the plan. */
const LARGE_AMOUNT_WARNING_THRESHOLD = 100_000;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const OPERATION_ALIASES: Record<string, string> = {
  create_contact: 'create_constituent',
  create_donor: 'create_constituent',
  create_gift: 'record_gift',
  record_donation: 'record_gift',
  create_deal: 'create_opportunity',
  create_expense: 'create_bill',
  issue_bill: 'create_bill',
};

export function normalizeWriteOperation(operation = ''): string {
  const lowered = String(operation || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  return OPERATION_ALIASES[lowered] || lowered;
}

/** The write operations a provider is declared to support, after alias resolution. */
export function getProviderWriteOperations(provider = ''): string[] {
  const normalized = normalizeProviderKey(provider);
  return PROVIDER_DEFINITIONS[normalized]?.writeOperations ?? [];
}

export function providerSupportsWrite(provider = '', operation = ''): boolean {
  return getProviderWriteOperations(provider).includes(normalizeWriteOperation(operation));
}

// ─── Payload coercion ───────────────────────────────────────────────────────

function text(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Money, and the reason this is not `Number(value)`: `Number('')` is 0 and
 * `Number(' 12 ')` is 12, so a blank amount would sail through as a zero-dollar
 * gift and a stray unit would round-trip silently. Anything that is not a finite
 * positive number returns null and the caller records a `payload_invalid`.
 */
function money(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const raw = typeof value === 'string' ? value.replace(/[$,\s]/g, '') : value;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.round(parsed * 100) / 100;
}

/** Accepts a bare date or an ISO timestamp; always returns YYYY-MM-DD. */
function isoDate(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  if (ISO_DATE.test(raw)) return raw;
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString().slice(0, 10);
}

function invalid(message: string, field?: string): ConnectorWriteRefusal {
  return { code: 'payload_invalid', message, field };
}

function requireText(
  out: Record<string, unknown>,
  refusals: ConnectorWriteRefusal[],
  payload: Record<string, unknown>,
  field: string,
  label: string,
) {
  const value = text(payload[field]);
  if (!value) refusals.push(invalid(`${label} is required.`, field));
  else out[field] = value;
}

function optionalText(
  out: Record<string, unknown>,
  payload: Record<string, unknown>,
  fields: string[],
) {
  for (const field of fields) {
    const value = text(payload[field]);
    if (value) out[field] = value;
  }
}

function requireAmount(
  out: Record<string, unknown>,
  refusals: ConnectorWriteRefusal[],
  warnings: string[],
  payload: Record<string, unknown>,
  field = 'amount',
) {
  const value = money(payload[field]);
  if (value === null) {
    refusals.push(invalid(`${field} must be a positive amount.`, field));
    return;
  }
  out[field] = value;
  if (value >= LARGE_AMOUNT_WARNING_THRESHOLD) {
    warnings.push(
      `${field} is ${value.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}. Confirm this is not a units mistake before committing.`,
    );
  }
}

function requireDate(
  out: Record<string, unknown>,
  refusals: ConnectorWriteRefusal[],
  payload: Record<string, unknown>,
  field: string,
  label: string,
) {
  const value = isoDate(payload[field]);
  if (!value) refusals.push(invalid(`${label} must be a date (YYYY-MM-DD).`, field));
  else out[field] = value;
}

function normalizeBillLines(
  payload: Record<string, unknown>,
  refusals: ConnectorWriteRefusal[],
  warnings: string[],
): Array<Record<string, unknown>> {
  const raw = Array.isArray(payload.lines) ? payload.lines : [];
  if (raw.length === 0) {
    refusals.push(invalid('At least one bill line is required.', 'lines'));
    return [];
  }

  const lines: Array<Record<string, unknown>> = [];
  raw.forEach((entry, index) => {
    const line = (entry ?? {}) as Record<string, unknown>;
    const amount = money(line.amount);
    const account = text(line.account_external_id);
    if (amount === null) {
      refusals.push(
        invalid(`Line ${index + 1} needs a positive amount.`, `lines[${index}].amount`),
      );
    }
    if (!account) {
      refusals.push(
        invalid(
          `Line ${index + 1} needs the expense account it posts to.`,
          `lines[${index}].account_external_id`,
        ),
      );
    }
    if (amount === null || !account) return;
    const description = text(line.description);
    lines.push({ amount, account_external_id: account, ...(description ? { description } : {}) });
  });

  const total = lines.reduce((sum, line) => sum + Number(line.amount || 0), 0);
  if (total >= LARGE_AMOUNT_WARNING_THRESHOLD) {
    warnings.push(
      `Bill total is ${total.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}. Confirm this is not a units mistake before committing.`,
    );
  }
  return lines;
}

/**
 * Coerce and check a canonical payload for one operation.
 *
 * Unknown keys are DROPPED rather than forwarded. A caller who misspells a field
 * gets a missing-required refusal, which is loud, instead of the provider
 * quietly ignoring an extra property, which is not.
 */
export function validateWritePayload(
  operation: string,
  payload: Record<string, unknown> = {},
): {
  normalized: Record<string, unknown>;
  refusals: ConnectorWriteRefusal[];
  warnings: string[];
} {
  const normalized: Record<string, unknown> = {};
  const refusals: ConnectorWriteRefusal[] = [];
  const warnings: string[] = [];

  switch (normalizeWriteOperation(operation)) {
    case 'create_constituent': {
      const entityType = text(payload.entity_type) === 'organization' ? 'organization' : 'person';
      normalized.entity_type = entityType;
      if (entityType === 'organization') {
        requireText(normalized, refusals, payload, 'org_name', 'Organization name');
      } else {
        requireText(normalized, refusals, payload, 'last_name', 'Last name');
      }
      optionalText(normalized, payload, [
        'first_name',
        'email',
        'phone',
        'address_line1',
        'address_city',
        'address_state',
        'address_zip',
      ]);
      if (!normalized.email && !normalized.phone) {
        warnings.push(
          'No email or phone. The CRM cannot dedupe this against an existing record, so a duplicate is possible.',
        );
      }
      break;
    }

    case 'record_gift': {
      requireText(normalized, refusals, payload, 'constituent_external_id', 'Constituent id');
      requireAmount(normalized, refusals, warnings, payload);
      requireDate(normalized, refusals, payload, 'received_date', 'Gift date');
      normalized.currency = (text(payload.currency) || 'USD').toUpperCase();
      optionalText(normalized, payload, [
        'campaign_external_id',
        'fund_external_id',
        'appeal_external_id',
        'payment_method',
        'note',
      ]);
      break;
    }

    case 'create_opportunity': {
      requireText(normalized, refusals, payload, 'name', 'Opportunity name');
      requireAmount(normalized, refusals, warnings, payload);
      requireDate(normalized, refusals, payload, 'close_date', 'Close date');
      requireText(normalized, refusals, payload, 'stage', 'Stage');
      optionalText(normalized, payload, [
        'account_external_id',
        'campaign_external_id',
        'description',
      ]);
      break;
    }

    case 'create_bill': {
      requireText(normalized, refusals, payload, 'vendor_external_id', 'Vendor id');
      requireDate(normalized, refusals, payload, 'txn_date', 'Bill date');
      const lines = normalizeBillLines(payload, refusals, warnings);
      if (lines.length > 0) normalized.lines = lines;
      normalized.currency = (text(payload.currency) || 'USD').toUpperCase();
      if (payload.due_date !== undefined && payload.due_date !== null && payload.due_date !== '') {
        const due = isoDate(payload.due_date);
        if (!due) refusals.push(invalid('Due date must be a date (YYYY-MM-DD).', 'due_date'));
        else normalized.due_date = due;
      }
      optionalText(normalized, payload, ['doc_number', 'memo']);
      break;
    }

    default:
      refusals.push({
        code: 'operation_unknown',
        message: `Unknown write operation. Supported: ${CONNECTOR_WRITE_OPERATIONS.join(', ')}.`,
      });
  }

  return { normalized, refusals, warnings };
}

// ─── Idempotency ────────────────────────────────────────────────────────────

/** Stable JSON: object keys sorted at every level, so key order cannot change the hash. */
function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

/**
 * A content fingerprint for correlation on providers without deduplication.
 * QuickBooks uses a separate logical-operation key and provider requestid:
 * identical bill contents do not establish that two requests are one operation.
 */
export async function deriveIdempotencyKey(input: {
  nonprofitId: string;
  provider: string;
  operation: string;
  payload: Record<string, unknown>;
}): Promise<string> {
  const canonical = stableStringify({
    nonprofitId: input.nonprofitId,
    provider: normalizeProviderKey(input.provider),
    operation: normalizeWriteOperation(input.operation),
    payload: input.payload,
  });
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}

// ─── The plan ───────────────────────────────────────────────────────────────

function describe(provider: string, operation: string, payload: Record<string, unknown>): string {
  const amount = typeof payload.amount === 'number' ? payload.amount : null;
  const asMoney = (value: number) =>
    value.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

  switch (operation) {
    case 'record_gift':
      return `Record a ${amount === null ? '' : `${asMoney(amount)} `}gift in ${provider}.`;
    case 'create_opportunity':
      return `Create the opportunity "${payload.name}"${amount === null ? '' : ` for ${asMoney(amount)}`} in ${provider}.`;
    case 'create_constituent':
      return `Create a ${payload.entity_type === 'organization' ? 'organization' : 'person'} record in ${provider}.`;
    case 'create_bill': {
      const total = (payload.lines as Array<Record<string, unknown>> | undefined)?.reduce(
        (sum, line) => sum + Number(line.amount || 0),
        0,
      );
      return `Issue a ${total ? `${asMoney(total)} ` : ''}bill in ${provider}.`;
    }
    default:
      return `Run ${operation} against ${provider}.`;
  }
}

/**
 * Decide whether a write may happen and, if so, exactly what would be sent.
 *
 * The connector row is passed in rather than read here so this stays pure and so
 * the caller cannot skip the check by not fetching it: a null connector is a
 * refusal, never an absence of opinion.
 */
export async function planConnectorWrite(input: {
  nonprofitId: string;
  provider: string;
  operation: string;
  payload?: Record<string, unknown>;
  connector: Record<string, unknown> | null;
  idempotencyKey?: string | null;
  confirm?: boolean;
  mapperContext?: WriteMapperContext;
}): Promise<ConnectorWritePlan> {
  const provider = normalizeProviderKey(input.provider);
  const operation = normalizeWriteOperation(input.operation);
  const refusals: ConnectorWriteRefusal[] = [];
  const warnings: string[] = [];

  if (!PROVIDER_DEFINITIONS[provider]) {
    refusals.push({ code: 'provider_unknown', message: `Unknown provider "${input.provider}".` });
  } else if (!(CONNECTOR_WRITE_OPERATIONS as string[]).includes(operation)) {
    refusals.push({
      code: 'operation_unknown',
      message: `Unknown write operation "${input.operation}".`,
    });
  } else if (!providerSupportsWrite(provider, operation)) {
    const supported = getProviderWriteOperations(provider);
    refusals.push({
      code: 'write_not_supported',
      message: supported.length
        ? `${provider} write-out supports ${supported.join(', ')}, not ${operation}.`
        : `${provider} has no write-out path. It is a read-only connector today.`,
    });
  }

  const {
    normalized,
    refusals: payloadRefusals,
    warnings: payloadWarnings,
  } = validateWritePayload(operation, input.payload ?? {});
  refusals.push(...payloadRefusals);
  warnings.push(...payloadWarnings);

  if (!input.connector) {
    refusals.push({
      code: 'connector_missing',
      message: `This workspace has not connected ${provider}.`,
    });
  } else if (input.connector.is_enabled === false) {
    refusals.push({
      code: 'connector_disabled',
      message: `The ${provider} connector is turned off for this workspace.`,
    });
  } else if (!WRITABLE_STATUSES.has(String(input.connector.status))) {
    refusals.push({
      code: 'connector_not_connected',
      message: `The ${provider} connector is "${input.connector.status}". Reconnect it before writing.`,
    });
  }

  const explicitKey = typeof input.idempotencyKey === 'string' ? input.idempotencyKey.trim() : '';
  const isQuickBooksBill = provider === 'quickbooks' && operation === 'create_bill';
  if (isQuickBooksBill && input.confirm === true && !explicitKey) {
    refusals.push({
      code: 'operation_identity_required',
      message:
        'Confirm the bill with its original operation key so retries cannot create another bill.',
      field: 'idempotencyKey',
    });
  }
  const idempotencyKey = isQuickBooksBill
    ? explicitKey || (input.confirm === true ? '' : crypto.randomUUID())
    : explicitKey ||
      (await deriveIdempotencyKey({
        nonprofitId: input.nonprofitId,
        provider,
        operation,
        payload: normalized,
      }));

  const allowed = refusals.length === 0;
  let envelope = null;
  if (allowed) {
    try {
      const context = { ...input.mapperContext };
      if (isQuickBooksBill) {
        context.requestId = await deriveQuickBooksRequestId({
          nonprofitId: input.nonprofitId,
          connectorId: input.connector?.id,
          realmId: context.realmId,
          operation,
          operationKey: idempotencyKey,
        });
      }
      envelope = buildWriteEnvelope(provider, operation, normalized, context);
    } catch (err) {
      refusals.push({
        code: 'write_not_implemented',
        message: err instanceof Error ? err.message : 'Unable to build the provider write request.',
      });
    }
  }

  const stillAllowed = refusals.length === 0;
  return {
    provider,
    operation,
    mode: stillAllowed && input.confirm === true ? 'live' : 'dry_run',
    allowed: stillAllowed,
    refusals,
    warnings,
    idempotencyKey,
    normalizedPayload: normalized,
    summary: describe(provider, operation, normalized),
    envelope: stillAllowed ? envelope : null,
  };
}
