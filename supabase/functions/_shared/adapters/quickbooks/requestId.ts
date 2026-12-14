function identityPart(label: string, value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`QuickBooks write-out needs ${label} to derive requestid.`);
  }
  return value.trim();
}

/** The operation key must already be bound to its approved payload by the caller. */
export async function deriveQuickBooksRequestId(input: {
  nonprofitId: string;
  connectorId: unknown;
  realmId: unknown;
  operation: string;
  operationKey: string;
}): Promise<string> {
  const identity = [
    'mindlight-quickbooks-write-v1',
    identityPart('the nonprofit id', input.nonprofitId),
    identityPart('the persisted connector id', input.connectorId),
    identityPart('the company file id (realm_id)', input.realmId),
    identityPart('the operation', input.operation),
    identityPart('the operation key', input.operationKey),
  ];
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(JSON.stringify(identity)),
  );
  const hash = Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  return `mlqbo_${hash.slice(0, 40)}`;
}

/** Intuit permits 50 characters for non-batch requestid values. */
export function requireQuickBooksRequestId(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,50}$/.test(value)) {
    throw new Error(
      'QuickBooks bill writes require one valid requestid (1-50 URL-safe characters).',
    );
  }
  return value;
}
