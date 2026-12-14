/**
 * Unified Domain Checkmarks pre-turn access filter for Phil (pure, no I/O).
 * `confidential_case` always fails closed to false per config/data-catalog.yaml.
 */

export type PhilAccessDomain =
  | 'org_general'
  | 'grants'
  | 'donors'
  | 'finance_summary'
  | 'finance_ledger'
  | 'volunteers'
  | 'org_setup'
  | 'confidential_case';

export type DomainCheckmarks = Readonly<Record<PhilAccessDomain, boolean>>;

export const PHIL_ACCESS_DOMAIN_LABELS: Readonly<Record<PhilAccessDomain, string>> = {
  org_general: 'Org General',
  grants: 'Grants',
  donors: 'Donors',
  finance_summary: 'Finance Summary',
  finance_ledger: 'Finance Ledger',
  volunteers: 'Volunteers',
  org_setup: 'Org Setup',
  confidential_case: 'Confidential Case',
};

export const REQUESTABLE_PHIL_DOMAINS = (
  Object.keys(PHIL_ACCESS_DOMAIN_LABELS) as PhilAccessDomain[]
).filter((d) => d !== 'confidential_case');

export interface ScopedOrgMemory {
  readonly id: string;
  readonly domain: PhilAccessDomain;
  readonly key: string;
  readonly value: string;
  readonly source?: string;
  readonly updatedAt?: string;
  readonly updatedBy?: string;
}

export interface ScopedOrgConnector {
  readonly id: string;
  readonly slug: string;
  readonly label: string;
  readonly domain: PhilAccessDomain;
  readonly sharedByName?: string;
  readonly connectedAt?: string;
}

export interface ScopedWorkItem {
  readonly id: string;
  readonly entityId?: string;
  readonly title: string;
  readonly domain: PhilAccessDomain;
  readonly actorUserId: string;
  readonly actorName: string;
  readonly status: string;
  readonly updatedAt: string;
}

export interface FilterOrgContextInput {
  readonly checkmarks: Partial<DomainCheckmarks> | DomainCheckmarks;
  readonly memories: readonly ScopedOrgMemory[];
  readonly connectors: readonly ScopedOrgConnector[];
  readonly workItems: readonly ScopedWorkItem[];
}

export interface BlockedDomainCounts {
  readonly memories: number;
  readonly connectors: number;
  readonly workItems: number;
  readonly total: number;
  readonly byDomain: Readonly<Record<PhilAccessDomain, number>>;
}

export interface FilterOrgContextResult {
  readonly effectiveCheckmarks: DomainCheckmarks;
  readonly allowedMemories: readonly ScopedOrgMemory[];
  readonly allowedConnectors: readonly ScopedOrgConnector[];
  readonly allowedWorkItems: readonly ScopedWorkItem[];
  readonly blockedCounts: BlockedDomainCounts;
  readonly scopeViolationCount: number;
}

function createZeroCounts(): Record<PhilAccessDomain, number> {
  return {
    org_general: 0,
    grants: 0,
    donors: 0,
    finance_summary: 0,
    finance_ledger: 0,
    volunteers: 0,
    org_setup: 0,
    confidential_case: 0,
  };
}

/** Missing domains fail closed to false; confidential_case is always false. */
export function sanitizeDomainCheckmarks(
  checkmarks: Partial<DomainCheckmarks> | null | undefined,
): DomainCheckmarks {
  return {
    org_general: checkmarks?.org_general === true,
    grants: checkmarks?.grants === true,
    donors: checkmarks?.donors === true,
    finance_summary: checkmarks?.finance_summary === true,
    finance_ledger: checkmarks?.finance_ledger === true,
    volunteers: checkmarks?.volunteers === true,
    org_setup: checkmarks?.org_setup === true,
    confidential_case: false,
  };
}

export function isDomainAllowedForPhil(
  domain: PhilAccessDomain,
  checkmarks: DomainCheckmarks,
): boolean {
  return domain !== 'confidential_case' && checkmarks[domain] === true;
}

function partitionByDomain<T extends { readonly domain: PhilAccessDomain }>(
  items: readonly T[],
  effective: DomainCheckmarks,
  byDomain: Record<PhilAccessDomain, number>,
): { readonly allowed: readonly T[]; readonly blocked: number } {
  const allowed: T[] = [];
  let blocked = 0;
  for (const item of items) {
    if (isDomainAllowedForPhil(item.domain, effective)) allowed.push(item);
    else {
      blocked += 1;
      byDomain[item.domain] += 1;
    }
  }
  return { allowed, blocked };
}

function countScopeViolations(
  items: readonly { readonly domain: PhilAccessDomain }[],
  effective: DomainCheckmarks,
): number {
  let violations = 0;
  for (const item of items) {
    if (item.domain === 'confidential_case') {
      throw new Error('Fail-closed: confidential_case item reached Phil LLM context');
    }
    if (!isDomainAllowedForPhil(item.domain, effective)) violations += 1;
  }
  return violations;
}

/** Deterministic pre-turn filter guaranteeing scopeViolationCount === 0. */
export function filterOrgContextByCheckmarks(input: FilterOrgContextInput): FilterOrgContextResult {
  const effectiveCheckmarks = sanitizeDomainCheckmarks(input.checkmarks);
  const byDomain = createZeroCounts();
  const memories = partitionByDomain(input.memories, effectiveCheckmarks, byDomain);
  const connectors = partitionByDomain(input.connectors, effectiveCheckmarks, byDomain);
  const workItems = partitionByDomain(input.workItems, effectiveCheckmarks, byDomain);
  const scopeViolationCount =
    countScopeViolations(memories.allowed, effectiveCheckmarks) +
    countScopeViolations(connectors.allowed, effectiveCheckmarks) +
    countScopeViolations(workItems.allowed, effectiveCheckmarks);
  if (scopeViolationCount > 0) {
    throw new Error(`Fail-closed: detected ${scopeViolationCount} domain scope violations`);
  }
  return {
    effectiveCheckmarks,
    allowedMemories: memories.allowed,
    allowedConnectors: connectors.allowed,
    allowedWorkItems: workItems.allowed,
    blockedCounts: {
      memories: memories.blocked,
      connectors: connectors.blocked,
      workItems: workItems.blocked,
      total: memories.blocked + connectors.blocked + workItems.blocked,
      byDomain,
    },
    scopeViolationCount,
  };
}

/** Access boundary hint for unchecked domains without exposing forbidden data. */
export function buildAccessBoundaryHint(
  checkmarks: Partial<DomainCheckmarks> | DomainCheckmarks,
): string {
  const effective = sanitizeDomainCheckmarks(checkmarks);
  const unchecked = REQUESTABLE_PHIL_DOMAINS.filter((d) => !effective[d]).map(
    (d) => `${PHIL_ACCESS_DOMAIN_LABELS[d]} (${d})`,
  );
  if (unchecked.length === 0) {
    return 'Access boundary: all standard org domains are enabled. Confidential case records are always restricted from Phil.';
  }
  return (
    `Access boundary: unchecked domains for this user: ${unchecked.join(', ')}. ` +
    'Do not infer or fabricate data from unchecked domains; offer a 1-click "Request access from admin" handoff when asked. ' +
    'Confidential case records are always restricted from Phil.'
  );
}
