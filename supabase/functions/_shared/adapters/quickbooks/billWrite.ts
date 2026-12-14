import type {
  ConnectorWriteEnvelope,
  ConnectorWriteExternalRef,
} from '../../connectorWriteContract.ts';
import { readExternalRef } from '../mappers/writeMappers.ts';
import { requireQuickBooksRequestId } from './requestId.ts';
import { fetchGuardedRedirects } from '../../ssrfGuard.ts';

const QUICKBOOKS_API_ORIGINS = new Set([
  'https://quickbooks.api.intuit.com',
  'https://sandbox-quickbooks.api.intuit.com',
]);

export class QuickBooksBillWriteError extends Error {
  constructor(
    readonly outcome: 'rejected' | 'unknown',
    readonly requestId: string,
    detail: string,
    options?: ErrorOptions,
  ) {
    super(
      outcome === 'unknown'
        ? `QuickBooks bill outcome is unknown: ${detail}. Retry only the same approved operation and requestid.`
        : `QuickBooks rejected the write: ${detail}`,
      options,
    );
    this.name = 'QuickBooksBillWriteError';
  }
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function faultDetail(fault: unknown): string | null {
  const fields = record(fault);
  const errors = fields?.Error ?? fields?.error;
  const error = Array.isArray(errors) ? record(errors[0]) : null;
  const detail = error?.Detail ?? error?.detail ?? error?.Message ?? error?.message;
  return typeof detail === 'string' && detail.trim() ? detail : null;
}

/** One provider attempt. The caller persists identity, payload, and completed receipts. */
export async function postQuickBooksBill(input: {
  baseUrl: string;
  accessToken: string;
  envelope: ConnectorWriteEnvelope;
}): Promise<ConnectorWriteExternalRef> {
  const url = new URL(`${input.baseUrl}${input.envelope.path}`);
  if (!QUICKBOOKS_API_ORIGINS.has(url.origin) || url.username || url.password) {
    throw new Error('Bill writes require an official QuickBooks API origin.');
  }
  const requestIds = url.searchParams.getAll('requestid');
  const requestId = requireQuickBooksRequestId(requestIds.length === 1 ? requestIds[0] : null);
  let resp: Response;
  try {
    resp = await fetchGuardedRedirects(
      url.toString(),
      {
        method: input.envelope.method,
        headers: {
          Authorization: `Bearer ${input.accessToken}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(input.envelope.body),
      },
      { maxRedirects: 0 },
    );
  } catch (cause) {
    throw new QuickBooksBillWriteError('unknown', requestId, 'No provider response was received', {
      cause,
    });
  }

  const parsed: unknown = await resp.json().catch(() => null);
  const data = record(parsed);
  const fault = data?.Fault ?? data?.fault;
  const hasFault = fault !== undefined && fault !== null;
  if (!resp.ok || hasFault) {
    const detail = faultDetail(fault) || `HTTP ${resp.status} ${resp.statusText}`;
    const rejected =
      (resp.ok && hasFault) || (resp.status >= 400 && resp.status < 500 && resp.status !== 408);
    throw new QuickBooksBillWriteError(rejected ? 'rejected' : 'unknown', requestId, detail);
  }

  const ref = readExternalRef('quickbooks', data ?? {});
  if (!ref.externalId) {
    throw new QuickBooksBillWriteError('unknown', requestId, 'The response has no valid bill ID');
  }
  return ref;
}
