/**
 * Bi-temporal org assertion write and supersession helpers (public.org_assertions).
 * Kept in `@lib/orgRecord` and loaded dynamically by `orgAssertionsApi` so
 * read-heavy `@api` entry consumers do not pay the write-path bundle cost.
 */
import type { ApiResponse } from '../../api/apiClientTypes';
import type {
  CloseOrgRecordAssertionInput,
  OrgAssertionRow,
  OrgRecordAssertionInput,
  OrgRecordEntityDomain,
  OrgRecordSupersessionReason,
} from '../../api/domains/orgAssertions';

const ASSERTION_HISTORY_COLS =
  'id, nonprofit_id, field_key, value_scalar, valid_from, valid_to, recorded_at, source_system, provided_or_inferred, verification_level, superseded_by, supersession_reason';

const ASSERTION_WRITE_COLS =
  'id, nonprofit_id, entity_domain, field_key, value_scalar, value_structured, valid_from, valid_to, observed_at, recorded_at, source_system, source_record_id, provided_or_inferred, verification_level, confidence, superseded_by, supersession_reason';

interface ReadChain {
  select: (cols: string) => ReadChain;
  eq: (c: string, v: unknown) => ReadChain;
  in: (c: string, v: readonly unknown[]) => ReadChain;
  is: (c: string, v: null) => ReadChain;
  order: (c: string, o: { ascending: boolean }) => ReadChain;
  limit: (n: number) => ReadChain;
}

interface AssertionQueryClient {
  query: <T>(table: string, fn: (q: ReadChain) => unknown) => Promise<ApiResponse<T[]>>;
}

function readAssertionRows(
  client: AssertionQueryClient,
  columns: string,
  nonprofitId: string,
  filterCol: string,
  filterVals: readonly string[],
  limit: number,
): Promise<ApiResponse<OrgAssertionRow[]>> {
  return client.query<OrgAssertionRow>('org_assertions', (q) =>
    q
      .select(columns)
      .eq('nonprofit_id', nonprofitId)
      .in(filterCol, [...filterVals])
      .is('deleted_at', null)
      .order('recorded_at', { ascending: false })
      .limit(limit),
  );
}

function readAssertionHistory(
  client: AssertionQueryClient,
  nonprofitId: string,
  fieldKeys: readonly string[],
  limit = 100,
): Promise<ApiResponse<OrgAssertionRow[]>> {
  return readAssertionRows(
    client,
    ASSERTION_HISTORY_COLS,
    nonprofitId,
    'field_key',
    fieldKeys,
    limit,
  );
}

function listAssertionFacts(
  client: AssertionQueryClient,
  nonprofitId: string,
  limit = 250,
): Promise<ApiResponse<OrgAssertionRow[]>> {
  return readAssertionRows(
    client,
    ASSERTION_WRITE_COLS,
    nonprofitId,
    'entity_domain',
    ['identity', 'governance', 'financials'],
    limit,
  );
}

type DbErr = { message: string } | null;

interface AssertionQueryChain<T> {
  eq: (col: string, val: unknown) => AssertionQueryChain<T>;
  in: (col: string, vals: readonly unknown[]) => AssertionQueryChain<T>;
  is: (col: string, val: null | boolean) => AssertionQueryChain<T>;
  limit: (count: number) => AssertionQueryChain<T>;
  select: (cols: string) => AssertionQueryChain<T>;
  single: () => Promise<{ data: T | null; error: DbErr }>;
  then: Promise<{ data: T[] | null; error: DbErr }>['then'];
}

interface AssertionWriteClient {
  from: (table: 'org_assertions') => {
    select: (cols: string) => AssertionQueryChain<{ id: string }>;
    insert: (payload: Record<string, unknown>) => AssertionQueryChain<OrgAssertionRow>;
    update: (payload: Record<string, unknown>) => AssertionQueryChain<OrgAssertionRow>;
  };
}

const toError = (e: unknown): Error =>
  e instanceof Error
    ? e
    : new Error((e as { message?: string })?.message || 'Assertion request failed');

const normalizeTimestamp = (raw?: string): string | null => {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? `${trimmed}T00:00:00.000Z` : trimmed;
};

const canonicalize = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(canonicalize)
    : v && typeof v === 'object'
      ? Object.fromEntries(
          Object.keys(v as Record<string, unknown>)
            .sort()
            .map((k) => [k, canonicalize((v as Record<string, unknown>)[k])]),
        )
      : v;

export async function computeAssertionContentHash(input: {
  nonprofitId: string;
  entityDomain: string;
  fieldKey: string;
  valueScalar: string | null;
  valueStructured: Record<string, unknown>;
  validFrom: string;
  sourceSystem: string;
  sourceRecordId: string | null;
}): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(JSON.stringify(canonicalize(input))),
  );
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function fetchOpenSlotIds(
  client: AssertionWriteClient,
  nonprofitId: string,
  domain: OrgRecordEntityDomain,
  fieldKey: string,
) {
  const { data, error } = await client
    .from('org_assertions')
    .select('id')
    .eq('nonprofit_id', nonprofitId)
    .eq('entity_domain', domain)
    .eq('field_key', fieldKey)
    .is('valid_to', null)
    .is('deleted_at', null)
    .limit(50);
  return error
    ? { ids: [] as string[], error: toError(error) }
    : { ids: (data ?? []).map((r) => r.id), error: null };
}

const closeOpenRows = (
  client: AssertionWriteClient,
  ids: readonly string[],
  validTo: string,
  reason: OrgRecordSupersessionReason,
) =>
  client
    .from('org_assertions')
    .update({ valid_to: validTo, supersession_reason: reason })
    .in('id', ids)
    .is('valid_to', null)
    .is('deleted_at', null);

async function recordAssertionFact(
  rawClient: unknown,
  input: OrgRecordAssertionInput,
): Promise<ApiResponse<OrgAssertionRow>> {
  const client = rawClient as AssertionWriteClient | null;
  if (!client) return { data: null, error: new Error('Supabase client unavailable') };
  const nowIso = new Date().toISOString();
  const validFrom = normalizeTimestamp(input.validFrom) ?? nowIso;
  const reason: OrgRecordSupersessionReason = input.supersessionReason ?? 'human_correction';
  const valueScalar = input.valueScalar ?? null;
  const valueStructured = input.valueStructured ?? {};
  const sourceRecordId = input.sourceRecordId ?? null;
  const contentHash = await computeAssertionContentHash({
    nonprofitId: input.nonprofitId,
    entityDomain: input.entityDomain,
    fieldKey: input.fieldKey,
    valueScalar,
    valueStructured,
    validFrom,
    sourceSystem: 'mindlight',
    sourceRecordId,
  });
  const open = await fetchOpenSlotIds(
    client,
    input.nonprofitId,
    input.entityDomain,
    input.fieldKey,
  );
  if (open.error) return { data: null, error: open.error };
  if (open.ids.length > 0) {
    const { error: closeErr } = await closeOpenRows(client, open.ids, validFrom, reason);
    if (closeErr) return { data: null, error: toError(closeErr) };
  }
  const { data: inserted, error: insertErr } = await client
    .from('org_assertions')
    .insert({
      nonprofit_id: input.nonprofitId,
      entity_domain: input.entityDomain,
      field_key: input.fieldKey,
      value_scalar: valueScalar,
      value_structured: valueStructured,
      provided_or_inferred: 'provided',
      verification_level: 'L1',
      confidence: 1,
      source_system: 'mindlight',
      source_record_id: sourceRecordId,
      observed_at: nowIso,
      recorded_at: nowIso,
      valid_from: validFrom,
      valid_to: null,
      content_hash: contentHash,
      superseded_by: null,
      supersession_reason: null,
      publication_state: 'private',
    })
    .select(ASSERTION_WRITE_COLS)
    .single();
  if (insertErr || !inserted) {
    if (open.ids.length > 0) {
      const { error: rollbackErr } = await client
        .from('org_assertions')
        .update({ valid_to: null, supersession_reason: null })
        .in('id', open.ids);
      void rollbackErr;
    }
    return { data: null, error: toError(insertErr ?? new Error('Failed to record assertion')) };
  }
  if (open.ids.length > 0) {
    const { error: linkErr } = await client
      .from('org_assertions')
      .update({ superseded_by: inserted.id })
      .in('id', open.ids);
    if (linkErr) return { data: inserted, error: toError(linkErr) };
  }
  return { data: inserted, error: null };
}

async function closeAssertionFact(
  rawClient: unknown,
  input: CloseOrgRecordAssertionInput,
): Promise<ApiResponse<OrgAssertionRow[]>> {
  const client = rawClient as AssertionWriteClient | null;
  if (!client) return { data: null, error: new Error('Supabase client unavailable') };
  const open = await fetchOpenSlotIds(
    client,
    input.nonprofitId,
    input.entityDomain,
    input.fieldKey,
  );
  if (open.error) return { data: null, error: open.error };
  if (open.ids.length === 0) return { data: [], error: null };
  const { data, error } = await closeOpenRows(
    client,
    open.ids,
    normalizeTimestamp(input.validTo) ?? new Date().toISOString(),
    input.supersessionReason ?? 'human_correction',
  ).select(ASSERTION_WRITE_COLS);
  return error ? { data: null, error: toError(error) } : { data: data ?? [], error: null };
}

export function createOrgAssertionsOps(rawApi: unknown) {
  const apiRef = rawApi as AssertionQueryClient & { supabase?: unknown };
  return {
    history: (nonprofitId: string, fieldKeys: readonly string[], limit = 100) =>
      readAssertionHistory(apiRef, nonprofitId, fieldKeys, limit),
    listOrgRecordFacts: (nonprofitId: string, limit = 250) =>
      listAssertionFacts(apiRef, nonprofitId, limit),
    recordFact: (input: OrgRecordAssertionInput) => recordAssertionFact(apiRef?.supabase, input),
    closeFact: (input: CloseOrgRecordAssertionInput) => closeAssertionFact(apiRef?.supabase, input),
  };
}
