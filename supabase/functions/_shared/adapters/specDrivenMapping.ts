/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

/**
 * The pure half of `SpecDrivenAdapter`: credentials to headers, spec `map` and
 * `transforms` to canonical records, and a walk result to sync-run warnings.
 *
 * Separated from the adapter for the reason `runtime/paging.ts` is separated
 * from `runtime/restApiKey.ts`: none of this needs a network, a clock or a
 * Supabase client, so the cases that used to be production incidents (a header
 * built from a credential field nobody stored, a transform whose input silently
 * resolved to undefined) are unit tests.
 */
import { readPath } from '../connectors/runtime/paging.ts';
import type { FetchAllResult } from '../connectors/runtime/restApiKey.ts';
import { transformByName } from '../connectors/transforms.ts';
import type { ConnectorAuth, EndpointSpec, EntityMapSpec } from '../connectors/types.ts';
import {
  designationList,
  money,
  rec,
  sourceRecord,
  str,
  tagList,
  type CanonicalConstituent,
  type CanonicalGift,
} from './mappers/canonical.ts';
import type { CanonicalGrantApplication } from './mappers/canonicalGrants.ts';

/**
 * Request headers for one org's stored credentials.
 *
 * Throws naming the FIELD when a value is missing, never printing the value.
 * A missing field used to surface as the vendor's 401, which reads to an
 * operator as "your key is wrong" when the truth is "we sent an empty header",
 * and those two sentences send a support ticket to opposite places.
 */
export function buildAuthHeaders(
  auth: ConnectorAuth,
  credentials: Record<string, unknown> | null | undefined,
): Record<string, string> {
  const bag = rec(credentials);
  const field = (name: string): string => {
    const value = bag[name];
    if (typeof value !== 'string' || !value.trim()) {
      throw new Error(
        `the stored credentials carry no '${name}', so this connector cannot authenticate a request`,
      );
    }
    return value.trim();
  };

  const headers: Record<string, string> = { Accept: 'application/json' };
  switch (auth.style) {
    case 'header':
      headers[auth.header] = field(auth.from);
      break;
    case 'bearer':
      headers.Authorization = `Bearer ${field(auth.from)}`;
      break;
    case 'basic': {
      headers.Authorization = `Basic ${btoa(`${field(auth.user)}:${field(auth.pass)}`)}`;
      break;
    }
  }
  return headers;
}

/** Mask a secret to a non-sensitive hint (`••••last4` for len >= 8, `••••••••` for 1..7, null if blank). */
export function maskSecretHint(secret: unknown): string | null {
  if (typeof secret !== 'string') return null;
  const trimmed = secret.trim();
  if (!trimmed) return null;
  if (trimmed.length >= 8) return `\u2022\u2022\u2022\u2022${trimmed.slice(-4)}`;
  return '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022';
}

/** The credential fields an `auth` block names. Nothing else is worth storing. */
export function authFields(auth: ConnectorAuth): string[] {
  if (auth.style === 'basic') return [auth.user, auth.pass];
  return [auth.from];
}

/**
 * The first endpoint, reshaped into a single validation request.
 *
 * `page: { style: 'none' }` is what stops `fetchAll` after one response, and the
 * size lands in the path because `pageParams` deliberately emits no parameters
 * for `none`. Asking a vendor for one record to prove a key works is politeness
 * that costs nothing; asking for a full page on every Connect click is not.
 */
export function probeEndpoint(endpoint: EndpointSpec): EndpointSpec {
  const sizeParam = endpoint.page.sizeParam;
  const path = sizeParam
    ? `${endpoint.path}${endpoint.path.includes('?') ? '&' : '?'}${encodeURIComponent(sizeParam)}=1`
    : endpoint.path;
  return { ...endpoint, path, page: { style: 'none' } };
}

/**
 * The input a named transform receives when its field declares no `map` path.
 *
 * A field in both `map` and `transforms` reads its declared path (see
 * `mapRecord`), which is how every money field names its source. A transform
 * with no path has only its canonical name to go on: the dotted canonical name
 * is tried first, then exactly one case-insensitive top-level key (Bloomerang
 * sends `Id` for `external_id`). More than one match resolves to undefined
 * rather than picking a winner, because a transform quietly reading the wrong
 * column is worse than one that reads nothing. The full record is always the
 * second argument, which is how `joinName` works.
 */
export function transformInput(source: Record<string, unknown>, field: string): unknown {
  const direct = readPath(source, field);
  if (direct !== undefined) return direct;
  const wanted = field.toLowerCase();
  const hits = Object.keys(source).filter((k) => k.toLowerCase() === wanted);
  return hits.length === 1 ? source[hits[0]] : undefined;
}

function isPresentMappedValue(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') return false;
  return true;
}

/**
 * Read a mapped field path out of a source record, supporting `|`-delimited
 * fallback paths (`campaign.title|campaign_title|campaign_code|campaign_id`)
 * where the first non-empty scalar or non-empty list wins. Single paths
 * delegate directly to `readPath` so every existing single-path spec behaves
 * identically.
 */
export function readMappedPath(source: unknown, path: string | undefined): unknown {
  if (!path || !path.includes('|')) return readPath(source, path);
  for (const candidate of path.split('|')) {
    const trimmed = candidate.trim();
    if (!trimmed) continue;
    const value = readPath(source, trimmed);
    if (isPresentMappedValue(value)) return value;
  }
  return undefined;
}

/** One provider record through the spec's `map` and named `transforms`. */
export function mapRecord(entity: EntityMapSpec, record: unknown): Record<string, unknown> {
  const source = rec(record);
  const out: Record<string, unknown> = {};
  const map = entity.map ?? {};

  for (const [field, path] of Object.entries(map)) {
    out[field] = readMappedPath(source, path);
  }
  for (const [field, name] of Object.entries(entity.transforms ?? {})) {
    const transform = transformByName(name);
    if (!transform) {
      // Unreachable through `defineConnector`, which rejects an unknown name at
      // authoring time. Kept because a spec object built by hand in a test skips
      // that door, and silently writing undefined would be the failure mode.
      throw new Error(`spec transform '${name}' is not in the shared registry`);
    }
    // A declared path wins, and there is deliberately no fallback to the
    // canonical name when it resolves to nothing: Kindful's transform divides
    // by 100, and quietly reading some other `amount` column instead would be
    // the exact unit error it exists to prevent.
    const input = Object.hasOwn(map, field)
      ? readMappedPath(source, map[field])
      : transformInput(source, field);
    out[field] = transform(input, source);
  }
  return out;
}

/** Person unless the vendor's own word for the record says otherwise. */
function entityType(value: unknown): 'person' | 'organization' {
  const raw = (str(value) ?? '').toLowerCase();
  const organizational = ['org', 'compan', 'business', 'household', 'foundation', 'corp'];
  return organizational.some((w) => raw.includes(w)) ? 'organization' : 'person';
}

/** A mapped record as a canonical constituent, with the vendor payload kept whole. */
export function toConstituent(mapped: Record<string, unknown>, raw: unknown): CanonicalConstituent {
  const tags = tagList(mapped.tags);
  return {
    external_id: str(mapped.external_id) ?? '',
    entity_type: entityType(mapped.entity_type),
    first_name: str(mapped.first_name),
    last_name: str(mapped.last_name),
    name: str(mapped.name),
    email: str(mapped.email),
    phone: str(mapped.phone),
    org_name: str(mapped.org_name),
    address_line1: str(mapped.address_line1),
    address_city: str(mapped.address_city),
    address_state: str(mapped.address_state),
    address_zip: str(mapped.address_zip),
    notes_summary: str(mapped.notes_summary),
    ...(tags ? { tags } : {}),
    source_updated_at: str(mapped.source_updated_at),
    source_record: sourceRecord(raw),
  };
}

/** A mapped record as a canonical gift, with the vendor payload kept whole. */
export function toGift(mapped: Record<string, unknown>, raw: unknown): CanonicalGift {
  const designations = designationList(mapped.designations);
  return {
    external_id: str(mapped.external_id) ?? '',
    amount: money(mapped.amount),
    currency: str(mapped.currency),
    status: str(mapped.status),
    campaign: str(mapped.campaign),
    appeal: str(mapped.appeal),
    fund: str(mapped.fund),
    payment_method: str(mapped.payment_method),
    gift_type: str(mapped.gift_type),
    deductible_amount:
      mapped.deductible_amount === undefined ? undefined : money(mapped.deductible_amount),
    deposited_amount:
      mapped.deposited_amount === undefined ? undefined : money(mapped.deposited_amount),
    received_date: str(mapped.received_date) ?? str(mapped.created_at),
    source_updated_at: str(mapped.source_updated_at),
    recurring_series_id: str(mapped.recurring_series_id),
    ...(designations ? { designations, is_split: designations.length > 1 } : {}),
    // The donor link. Declarable in a spec since 2026-09-02, when
    // `constituent_external_id` joined CANONICAL_SCHEMA_SPEC.gift; before that
    // `map` rejected it as "not a canonical field" and every spec-driven gift
    // arrived unattributed. `donorLookup` joins it against
    // `constituent.external_id` in the provider's own id space.
    constituent_external_id: str(mapped.constituent_external_id),
    source_record: sourceRecord(raw),
  };
}

/**
 * One endpoint walk as sync-run warnings, so an incomplete sync never reports
 * clean success. Same shape as `BloomerangAdapter.walkWarnings`, which is the
 * behaviour every spec-driven connector now inherits instead of re-deciding.
 */
export function walkWarnings(label: string, walk: FetchAllResult): string[] {
  const warnings: string[] = [];
  if (walk.truncated) {
    warnings.push(
      `${label}: stopped at the page ceiling after ${walk.pages} pages with the vendor still ` +
        'offering more, so this sync is INCOMPLETE and should be resumed from the checkpoint',
    );
  }
  if (walk.retries.length > 0) {
    warnings.push(
      `${label}: ${walk.retries.length} retried request(s): ${walk.retries.join('; ')}`,
    );
  }
  return warnings;
}

export function asObj(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

export function buildVaultConnectMeta(
  prevMeta: unknown,
  secret: unknown,
  userId: unknown,
  now: string,
  reason: string,
): Record<string, unknown> {
  return {
    ...asObj(prevMeta),
    key_hint: maskSecretHint(secret),
    key_added_at: now,
    key_added_by: typeof userId === 'string' && userId ? userId : null,
    verification_state: 'verified',
    last_verified_at: now,
    verification_reason: reason,
  };
}

export function toGrantApplication(
  mapped: Record<string, unknown>,
  raw: unknown,
): CanonicalGrantApplication {
  const s = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
  return {
    external_id: s(mapped.external_id) ?? String(mapped.external_id ?? ''),
    funder_name: s(mapped.funder_name),
    opportunity_external_id: s(mapped.opportunity_external_id),
    opportunity_title: s(mapped.opportunity_title),
    program_external_id: s(mapped.program_external_id),
    status: s(mapped.status),
    amount_requested: n(mapped.amount_requested),
    amount_awarded: n(mapped.amount_awarded),
    currency: s(mapped.currency),
    submitted_at: s(mapped.submitted_at),
    decided_at: s(mapped.decided_at),
    deadline: s(mapped.deadline),
    period_start: s(mapped.period_start),
    period_end: s(mapped.period_end),
    source_updated_at: s(mapped.source_updated_at),
    deleted_at: s(mapped.deleted_at),
    source_record:
      typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : undefined,
  };
}
