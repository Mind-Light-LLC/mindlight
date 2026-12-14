import { fetchGuardedRedirects } from '../../ssrfGuard.ts';

const ORIGINS = new Set([
  'https://quickbooks.api.intuit.com',
  'https://sandbox-quickbooks.api.intuit.com',
]);
function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
export async function readQuickBooksBillRecord(input: {
  baseUrl: string;
  accessToken: string;
  realmId: string;
  entity: 'Bill' | 'Vendor' | 'Account';
  id: string;
}): Promise<Record<string, unknown>> {
  const base = new URL(input.baseUrl);
  if (
    !ORIGINS.has(base.origin) ||
    base.username ||
    base.password ||
    base.pathname !== '/' ||
    base.search ||
    base.hash ||
    !/^[A-Za-z0-9_-]{1,64}$/.test(input.realmId) ||
    !/^[A-Za-z0-9_-]{1,200}$/.test(input.id) ||
    !['Bill', 'Vendor', 'Account'].includes(input.entity) ||
    !input.accessToken.trim()
  ) {
    throw new Error(
      'QuickBooks bill reads require an official origin and explicit company, entity and record ID.',
    );
  }
  const path = `/v3/company/${encodeURIComponent(input.realmId)}/${input.entity.toLowerCase()}/${encodeURIComponent(input.id)}?minorversion=65`;
  const response = await fetchGuardedRedirects(
    new URL(path, base).toString(),
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${input.accessToken}`, Accept: 'application/json' },
    },
    { maxRedirects: 0 },
  );
  const parsed: unknown = await response.json().catch(() => null);
  const envelope = record(parsed);
  const entity = record(envelope?.[input.entity]);
  if (
    !response.ok ||
    envelope?.Fault ||
    envelope?.fault ||
    !entity ||
    entity.Id !== input.id ||
    entity.sparse === true ||
    entity.status === 'Deleted'
  ) {
    throw new Error(
      `QuickBooks ${input.entity.toLowerCase()} could not be verified. Check the connection and record before continuing.`,
    );
  }
  return entity;
}
