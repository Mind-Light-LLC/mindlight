import type {
  InvoiceExecution,
  InvoiceExecutionIdentity,
  InvoiceExecutionStatus,
} from './invoiceExecutionContract.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HASH = /^[0-9a-f]{64}$/;
const REFERENCE = /^[A-Za-z0-9_-]{1,64}$/;
const STATUSES = new Set<unknown>(['planned', 'executing', 'written', 'rejected', 'unknown']);

export function invoiceRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
export function invoiceUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}
export function invoiceProviderId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(value);
}
function text(value: unknown, pattern: RegExp): string {
  if (typeof value !== 'string' || !pattern.test(value))
    throw new Error('The invoice receipt is invalid. Reload the plan.');
  return value;
}
function integer(value: unknown, min: number): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min)
    throw new Error('The invoice receipt amount or revision is invalid.');
  return value;
}
function day(value: unknown): string {
  const result = text(value, /^\d{4}-\d{2}-\d{2}$/);
  const date = new Date(`${result}T00:00:00Z`);
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== result)
    throw new Error('The invoice date is invalid.');
  return result;
}
function amountMatches(value: unknown, hundredths: number): boolean {
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value));
  return (
    !!match &&
    BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0')) === BigInt(hundredths)
  );
}
function providerBody(
  row: Record<string, unknown>,
  receipt: Omit<InvoiceExecution, 'providerBody'>,
): Record<string, unknown> {
  const body = invoiceRecord(row.provider_body);
  const lines = body?.Line;
  const line = Array.isArray(lines) && lines.length === 1 ? invoiceRecord(lines[0]) : null;
  const detail = invoiceRecord(line?.AccountBasedExpenseLineDetail);
  const allowed = new Set([
    'PrivateNote',
    'VendorRef',
    'CurrencyRef',
    'TxnDate',
    'Line',
    'DueDate',
    'DocNumber',
  ]);
  if (
    !body ||
    Object.keys(body).some((key) => !allowed.has(key)) ||
    body.PrivateNote !== `Mind Light execution ${receipt.executionId}` ||
    body.TxnDate !== receipt.invoiceDate ||
    invoiceRecord(body.VendorRef)?.value !== receipt.vendorRef ||
    invoiceRecord(body.CurrencyRef)?.value !== receipt.currency ||
    line?.DetailType !== 'AccountBasedExpenseLineDetail' ||
    invoiceRecord(detail?.AccountRef)?.value !== receipt.accountRef ||
    !amountMatches(line?.Amount, receipt.amountHundredths)
  ) {
    throw new Error('The provider body does not match the frozen invoice.');
  }
  if (body.DueDate !== undefined) day(body.DueDate);
  if (
    body.DocNumber !== undefined &&
    (typeof body.DocNumber !== 'string' || !body.DocNumber.trim())
  )
    throw new Error('The provider document number is invalid.');
  return structuredClone(body);
}
export function decodeInvoiceExecution(
  value: unknown,
  identity: InvoiceExecutionIdentity,
): InvoiceExecution {
  const row = invoiceRecord(value);
  if (
    !row ||
    typeof identity.nonprofitId !== 'string' ||
    !identity.nonprofitId.trim() ||
    row.id !== identity.executionId ||
    row.nonprofit_id !== identity.nonprofitId ||
    row.invoice_id !== identity.invoiceId ||
    row.fingerprint !== identity.fingerprint
  ) {
    throw new Error('The invoice plan changed or belongs to another organization. Reload it.');
  }
  if (!STATUSES.has(row.status)) throw new Error('The invoice receipt status is invalid.');
  const externalId =
    row.external_id === null ? null : text(row.external_id, /^[A-Za-z0-9_-]{1,200}$/);
  const requestId =
    row.provider_request_id === null ? null : text(row.provider_request_id, /^mlqbo_[a-f0-9]{40}$/);
  if (row.status === 'written' && !externalId)
    throw new Error('The written invoice receipt has no provider bill.');
  if (row.status !== 'written' && externalId !== null)
    throw new Error('The unfinished receipt cannot claim a provider bill.');
  const receipt = {
    nonprofitId: identity.nonprofitId,
    executionId: text(row.id, UUID),
    invoiceId: text(row.invoice_id, UUID),
    fingerprint: text(row.fingerprint, HASH),
    connectorId: text(row.connector_id, UUID),
    realmId: text(row.realm_id, REFERENCE),
    vendorRef: text(row.vendor_ref, REFERENCE),
    accountRef: text(row.account_ref, REFERENCE),
    amountHundredths: integer(row.amount_cents, 1),
    currency: text(row.currency, /^[A-Z]{3}$/),
    invoiceDate: day(row.invoice_date),
    invoiceRevision: integer(row.invoice_revision, 1),
    policyRevision: integer(row.policy_revision, 0),
    contentHash: text(row.content_hash, HASH),
    policyHash: text(row.policy_hash, HASH),
    status: row.status as InvoiceExecutionStatus,
    externalId,
    providerRequestId: requestId,
  };
  return { ...receipt, providerBody: providerBody(row, receipt) };
}
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  const object = invoiceRecord(value);
  if (object)
    return `{${Object.keys(object)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stable(object[key])}`)
      .join(',')}}`;
  return JSON.stringify(value);
}
export function assertSameInvoicePlan(before: InvoiceExecution, after: InvoiceExecution): void {
  const immutable = (row: InvoiceExecution) => {
    const {
      status: _status,
      externalId: _externalId,
      providerRequestId: _requestId,
      ...plan
    } = row;
    return stable(plan);
  };
  if (immutable(before) !== immutable(after))
    throw new Error('The frozen invoice plan changed. Reload it before continuing.');
}
