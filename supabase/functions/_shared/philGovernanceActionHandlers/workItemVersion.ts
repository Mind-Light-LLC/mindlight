const MAX_VERSION = 9223372036854775807n;

function exactVersion(value: unknown): string | null {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value >= 0 ? String(value) : null;
  }
  if (typeof value !== 'string' || !/^(0|[1-9]\d{0,18})$/.test(value)) return null;
  return BigInt(value) <= MAX_VERSION ? value : null;
}

export function expectedWorkItemVersion(body: Record<string, unknown>): unknown {
  if (body.expectedEntityVersion !== undefined) return body.expectedEntityVersion;
  const payload = body.payload;
  return payload !== null && typeof payload === 'object' && !Array.isArray(payload)
    ? (payload as Record<string, unknown>).expectedEntityVersion
    : undefined;
}

export function requireWorkItemVersion(row: Record<string, unknown>, expected: unknown): string {
  const submitted = exactVersion(expected);
  const current = exactVersion(row.entity_version);
  if (submitted === null || current === null) {
    throw new Error('A valid exact expectedEntityVersion is required. Refresh and try again.');
  }
  if (submitted !== current) {
    throw new Error('This work item changed since you loaded it. Refresh and try again.');
  }
  return current;
}
