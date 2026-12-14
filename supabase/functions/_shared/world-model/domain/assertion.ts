/**
 * Org-record assertions on the world-model snapshot.
 *
 * Current facts (`valid_to` null) from durable memory entries, field facts, and
 * Mission Ledger rows. Chat residue is not an org claim. An unlabeled
 * provided/inferred flag is inferred, never silently provided.
 *
 * Pure. No I/O. No `any`. No em dashes.
 */

export type ProvidedOrInferred = 'provided' | 'inferred';

export type AssertionOrigin = 'memory_entry' | 'field_fact' | 'ledger';

export type OrgAssertion = {
  id: string;
  field: string;
  content: string;
  providedOrInferred: ProvidedOrInferred;
  origin: AssertionOrigin;
  source: string;
  actor: string | null;
  validFrom: string | null;
  validTo: string | null;
  supersedesId: string | null;
  /** False for chat residue. Cite-or-strip refuses org claims citing these. */
  licensesOrgClaim: boolean;
};

const ORG_MEMORY_TYPES = new Set(['semantic', 'org', 'procedural']);
const CHAT_MEMORY_TYPES = new Set(['short_term', 'working', 'episodic']);
const LIVE_MEMORY_STATUSES = new Set(['active', 'approved']);

const ASSERTION_PROMPT_CAP = 25;
const ASSERTION_CONTENT_BOUND = 240;

/** `'provided'` only when the writer labelled it. Everything else is inferred. */
export function readProvidedOrInferred(value: unknown): ProvidedOrInferred {
  return value === 'provided' ? 'provided' : 'inferred';
}

export function memoryEntryLicensesOrgClaim(row: {
  memoryType: string;
  scope: string;
  status: string;
  conversationId: string | null;
}): boolean {
  if (CHAT_MEMORY_TYPES.has(row.memoryType)) return false;
  if ((row.conversationId ?? '').trim().length > 0) return false;
  if (row.scope !== 'nonprofit') return false;
  if (!ORG_MEMORY_TYPES.has(row.memoryType)) return false;
  if (!LIVE_MEMORY_STATUSES.has(row.status)) return false;
  return true;
}

function boundContent(content: string): string {
  const trimmed = content.trim();
  if (trimmed.length <= ASSERTION_CONTENT_BOUND) return trimmed;
  return trimmed.slice(0, ASSERTION_CONTENT_BOUND);
}

export type MemoryEntryProjectionInput = {
  id: string;
  content: string;
  memoryType: string;
  scope: string;
  status: string;
  conversationId: string | null;
  providedOrInferred: unknown;
  validFrom: string | null;
  validTo: string | null;
  supersedesId: string | null;
  actor: string | null;
  field?: string | null;
};

export function projectMemoryEntry(row: MemoryEntryProjectionInput): OrgAssertion | null {
  const id = row.id.trim();
  const content = boundContent(row.content);
  if (id.length === 0 || content.length === 0) return null;
  if ((row.validTo ?? '').trim().length > 0) return null;
  const field = (row.field ?? '').trim();
  return {
    id,
    field: field.length > 0 ? field : 'memory',
    content,
    providedOrInferred: readProvidedOrInferred(row.providedOrInferred),
    origin: 'memory_entry',
    source: 'phil_memory_entries',
    actor: row.actor,
    validFrom: row.validFrom,
    validTo: null,
    supersedesId: row.supersedesId,
    licensesOrgClaim: memoryEntryLicensesOrgClaim(row),
  };
}

export type FieldFactProjectionInput = {
  id: string;
  fieldKey: string;
  value: string | null;
  providedOrInferred: unknown;
  validFrom: string | null;
  validTo: string | null;
  supersededBy: string | null;
  sourceSystem: string;
};

export function projectFieldFact(row: FieldFactProjectionInput): OrgAssertion | null {
  const id = row.id.trim();
  const content = boundContent(row.value ?? '');
  const field = row.fieldKey.trim();
  if (id.length === 0 || content.length === 0 || field.length === 0) return null;
  if ((row.validTo ?? '').trim().length > 0) return null;
  const source = row.sourceSystem.trim();
  return {
    id,
    field,
    content,
    providedOrInferred: readProvidedOrInferred(row.providedOrInferred),
    origin: 'field_fact',
    source: source.length > 0 ? source : 'nonprofit_field_facts',
    actor: null,
    validFrom: row.validFrom,
    validTo: null,
    supersedesId: row.supersededBy,
    licensesOrgClaim: true,
  };
}

export type LedgerProjectionInput = {
  id: string;
  field: string;
  content: string;
  source: string;
};

export function projectLedgerAssertion(row: LedgerProjectionInput): OrgAssertion | null {
  const id = row.id.trim();
  const content = boundContent(row.content);
  const field = row.field.trim();
  const source = row.source.trim();
  if (id.length === 0 || content.length === 0 || field.length === 0 || source.length === 0) {
    return null;
  }
  return {
    id,
    field,
    content,
    providedOrInferred: 'provided',
    origin: 'ledger',
    source,
    actor: null,
    validFrom: null,
    validTo: null,
    supersedesId: null,
    licensesOrgClaim: true,
  };
}

/** Snapshot assertions are org-record only. Chat residue stays off this list. */
export function currentOrgAssertions(assertions: readonly OrgAssertion[]): OrgAssertion[] {
  return assertions.filter((row) => row.licensesOrgClaim);
}

export function formatAssertionPromptLines(assertions: readonly OrgAssertion[]): string[] {
  const citable = currentOrgAssertions(assertions)
    .filter((row) => row.content.length > 0)
    .slice(0, ASSERTION_PROMPT_CAP);
  if (citable.length === 0) return [];
  const lines = citable.map((row) => `- ${row.content} (id: ${row.id})`);
  return [
    'Current assertions (cite a specific fact as [assertion:<id>] using the id shown):',
    ...lines,
  ];
}
