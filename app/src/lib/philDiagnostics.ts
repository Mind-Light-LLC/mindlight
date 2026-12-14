import { getEdgeInvokeDetails } from './edgeInvokeDetails';

export function createPhilDebugId(): string {
  try {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  } catch {
    return `ph${Date.now().toString(36)}`;
  }
}

function messageFromUnknown(error: unknown): string {
  if (!error) return 'Unknown error';
  if (typeof error === 'string' && error.trim()) return error;
  if (error instanceof Error && error.message.trim()) return error.message;
  if (typeof error === 'object') {
    const rec = error as Record<string, unknown>;
    if (typeof rec.message === 'string' && rec.message.trim()) return rec.message;
    if (typeof rec.error === 'string' && rec.error.trim()) return rec.error;
    // NOT rec.details or rec.hint. Postgres writes the OFFENDING VALUE into
    // `details` on a constraint violation, e.g. `Key (email)=(jane@example.org)
    // already exists`, so lifting them into the reported message shipped real
    // donor and user data to Sentry. The Postgres `code` is kept because it
    // identifies the failure class without carrying a value.
    if (typeof rec.code === 'string' && rec.code.trim()) return `Database error ${rec.code}`;
  }
  return 'Unknown error';
}

export type PhilFailureReportContext = {
  phase: string;
  debugId?: string | null;
  modeKey?: string | null;
  modelId?: string | null;
  nonprofitId?: string | null;
  functionName?: string | null;
  conversationId?: string | null;
  displayJobId?: string | null;
  /** Error bucket (rate_limit, api_key, schema_drift, …) set by the recovery layer. */
  bucket?: string | null;
};

/**
 * Stable, JSON-friendly object for Sentry `extra`, copy-paste in DevTools, and support.
 */
export function buildPhilFailureReport(
  error: unknown,
  context: PhilFailureReportContext,
): Record<string, unknown> {
  const http = getEdgeInvokeDetails(error instanceof Error ? error : null);
  return {
    domain: 'Phil',
    phase: context.phase,
    debugId: context.debugId ?? null,
    modeKey: context.modeKey ?? null,
    modelId: context.modelId ?? null,
    nonprofitId: context.nonprofitId ?? null,
    conversationId: context.conversationId ?? null,
    displayJobId: context.displayJobId ?? null,
    bucket: context.bucket ?? null,
    message: messageFromUnknown(error),
    httpStatus: http?.status ?? null,
    httpPath: http?.path ?? null,
    edgeFunction: http?.functionName ?? context.functionName ?? null,
    responseCode: http?.responseCode ?? null,
  };
}
