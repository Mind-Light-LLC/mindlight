/**
 * `defineConnector` validates a spec at module load and throws with the exact
 * problem, so a malformed connector cannot reach a gate, a runtime or a user.
 *
 * ── Why validate here rather than only in a gate ─────────────────────────────
 *
 * A gate runs when someone runs it. A constructor runs every time the module is
 * imported, including from the runtime, the generator and every test. Putting
 * the rules here means there is no path that loads a spec without checking it,
 * which is the property `.claude/rules/security-truth.md` calls out: a guard you
 * just wrote proves nothing until you name the cases it does not cover.
 *
 * The rule this file exists to enforce is the completeness rule. Every canonical
 * field of a declared entity must be carried by `map`, `transforms` or both, or
 * declared in `unmapped`, and never carried and unmapped at once. Not mentioning
 * a field is rejected. That is the connector-path statement of the honesty rule
 * the intake path already keeps: fidelity may be partial, loss may not be silent.
 */

import { CANONICAL_SCHEMA_SPEC } from '../connectorRegistry.ts';
import { TRANSFORM_NAMES } from './transforms.ts';
import type { ConnectorAuth, ConnectorSpec, EndpointSpec, EntityMapSpec } from './types.ts';

const TRANSPORTS = new Set([
  'rest_oauth',
  'rest_api_key',
  'standard_file',
  'odbc',
  'operator_drop',
  'browser_login',
]);

const SLUG_RE = /^[a-z][a-z0-9_]{1,39}$/;
const CREDENTIAL_RE = /^[A-Z][A-Z0-9_]{2,63}$/;

/**
 * Reasons that are not reasons.
 *
 * An `unmapped` entry exists so a future reader knows why a field is empty. A
 * placeholder defeats that entirely while still passing a naive "is it a
 * non-empty string" check, so the filler set is explicit.
 */
const FILLER_REASONS = new Set([
  'todo',
  'tbd',
  'n/a',
  'na',
  'none',
  'intentional',
  'by design',
  'not applicable',
  'unknown',
  '?',
]);

const ACCOUNT_ENTITY_SCHEMA = {
  required: ['external_id', 'name'],
  fields:
    'number account_type restriction fund parent_account_id is_active balance currency source_updated_at'.split(
      ' ',
    ),
};
const LEDGER_ENTRY_ENTITY_SCHEMA = {
  required: ['external_id', 'posted_at', 'amount'],
  fields:
    'account_id account_name entry_type functional_class fund program_name counterparty_name organization_id memo reference reconciled currency source_updated_at'.split(
      ' ',
    ),
};
const CONNECTOR_ENTITY_SCHEMAS: Record<
  string,
  { required?: readonly string[]; fields?: readonly string[] }
> = {
  ...CANONICAL_SCHEMA_SPEC,
  account: ACCOUNT_ENTITY_SCHEMA,
  financial_account: ACCOUNT_ENTITY_SCHEMA,
  ledger_entry: LEDGER_ENTRY_ENTITY_SCHEMA,
  financial_transaction: LEDGER_ENTRY_ENTITY_SCHEMA,
};

const canonicalEntities = Object.keys(CONNECTOR_ENTITY_SCHEMAS);

/** Required plus optional fields for one canonical entity. */
function canonicalFieldsFor(entity: string): {
  required: readonly string[];
  all: readonly string[];
} {
  const def = CONNECTOR_ENTITY_SCHEMAS[entity] ?? {};
  const required = def.required ?? [];
  const all = [...new Set([...required, ...(def.fields ?? [])])];
  return { required, all };
}

class SpecError extends Error {
  constructor(slug: string, problems: string[]) {
    super(`Connector spec "${slug}" is invalid:\n` + problems.map((p) => `  - ${p}`).join('\n'));
    this.name = 'SpecError';
  }
}

function checkIdentity(spec: ConnectorSpec, problems: string[]): void {
  if (!SLUG_RE.test(spec.slug ?? '')) {
    problems.push(`slug must match ${SLUG_RE} (got ${JSON.stringify(spec.slug)})`);
  }
  if (!spec.name || !spec.name.trim()) problems.push('name is required');
  if (!TRANSPORTS.has(spec.transport)) {
    problems.push(
      `transport must be one of ${[...TRANSPORTS].join(', ')} (got ${JSON.stringify(spec.transport)})`,
    );
  }
}

function checkCredentials(spec: ConnectorSpec, problems: string[]): void {
  const creds = spec.credentials ?? [];
  if (!Array.isArray(creds)) {
    problems.push('credentials must be an array of names');
    return;
  }
  // A connector with no credentials is legitimate for `standard_file` and
  // `operator_drop`, where the org pushes data to us and there is nothing to
  // authenticate outbound. For the three pull transports it is always a bug.
  if (
    creds.length === 0 &&
    spec.transport !== 'standard_file' &&
    spec.transport !== 'operator_drop'
  ) {
    problems.push(
      `transport ${spec.transport} pulls from a vendor, so credentials cannot be empty`,
    );
  }
  const seen = new Set<string>();
  for (const c of creds) {
    if (typeof c !== 'string' || !CREDENTIAL_RE.test(c)) {
      problems.push(`credential ${JSON.stringify(c)} must be SCREAMING_SNAKE_CASE`);
      continue;
    }
    if (seen.has(c)) problems.push(`credential ${c} is listed twice`);
    seen.add(c);
  }
}

/**
 * Validate `auth` and its dependence on `baseUrl`.
 *
 * The empty-string cases are the ones worth naming. `from: ''` is not a typo a
 * reviewer catches: it type-checks, it reads as declared, and at runtime it
 * asks the credential bag for a field named "" and sends an empty header. The
 * vendor answers 401 and the org is told its key is wrong, which is the exact
 * shape of an unfindable support ticket. Both halves of `basic` get the same
 * check for the same reason.
 *
 * `auth` without `baseUrl` is rejected rather than defaulted: a runtime that
 * can build credentials but not an address executes nothing, and a spec that
 * looks executable and is not is worse than one that says so.
 */
function checkAuth(spec: ConnectorSpec, problems: string[]): void {
  const auth = spec.auth as ConnectorAuth | undefined;
  if (!auth) return;

  if (typeof auth !== 'object') {
    problems.push('auth must be an object');
    return;
  }
  if (!spec.baseUrl || !spec.baseUrl.trim()) {
    problems.push('a spec that declares auth must also declare baseUrl');
  }

  const named = (label: string, value: unknown): void => {
    if (typeof value !== 'string' || !value.trim()) {
      problems.push(
        `auth.${label} must name a non-empty field in the stored credentials (got ${JSON.stringify(value)})`,
      );
    }
  };

  switch (auth.style) {
    case 'header':
      if (typeof auth.header !== 'string' || !auth.header.trim()) {
        problems.push(
          `auth.header must be a non-empty header name (got ${JSON.stringify(auth.header)})`,
        );
      }
      named('from', auth.from);
      break;
    case 'bearer':
      named('from', auth.from);
      break;
    case 'basic':
      named('user', auth.user);
      named('pass', auth.pass);
      break;
    default:
      problems.push(
        `auth.style must be one of header, bearer, basic (got ${JSON.stringify((auth as { style?: unknown }).style)})`,
      );
  }
}

function checkEndpoint(key: string, ep: EndpointSpec, problems: string[]): void {
  if (!ep || typeof ep !== 'object') {
    problems.push(`endpoint ${key} must be an object`);
    return;
  }
  if (!ep.path || !ep.path.trim()) problems.push(`endpoint ${key} needs a path`);
  const page = ep.page;
  if (!page || typeof page !== 'object') {
    // Deliberately not defaulted. Four shipped adapters truncate every sync
    // because paging was implicit; making it a required declaration is the
    // cheapest place to stop the fifth.
    problems.push(`endpoint ${key} must declare page (use style 'none' to assert it is unpaged)`);
    return;
  }
  if (!['cursor', 'offset', 'page', 'next_url', 'none'].includes(page.style)) {
    problems.push(`endpoint ${key} page.style is invalid (got ${JSON.stringify(page.style)})`);
    return;
  }
  if (page.cursorFrom !== undefined && !['body_path', 'last_item_id'].includes(page.cursorFrom)) {
    problems.push(
      `endpoint ${key} page.cursorFrom must be 'body_path' or 'last_item_id' (got ${JSON.stringify(page.cursorFrom)})`,
    );
  }
  if (page.style === 'cursor') {
    if (page.cursorFrom === 'last_item_id') {
      // The cursor is the last record's id, so it is always derivable and can
      // never signal the end of the walk. Something in the body has to, and a
      // spec that does not name it would page forever or stop at one page
      // depending on the runtime's mood. Stripe's is `has_more`.
      if (!page.param || !page.morePath) {
        problems.push(
          `endpoint ${key} cursorFrom 'last_item_id' needs both page.param and page.morePath ` +
            'naming the response flag that says another page exists',
        );
      }
      if (page.cursorPath) {
        problems.push(
          `endpoint ${key} declares page.cursorPath and cursorFrom 'last_item_id'; the cursor comes from one place, not two`,
        );
      }
    } else if (!page.param || !page.cursorPath) {
      problems.push(`endpoint ${key} cursor paging needs both page.param and page.cursorPath`);
    }
  }
  // `morePath` only means something to a last_item_id walk. Elsewhere it reads
  // like a termination condition the runtime honours, and it is not one.
  if (page.morePath && page.cursorFrom !== 'last_item_id') {
    problems.push(
      `endpoint ${key} declares page.morePath, which is only read for cursorFrom 'last_item_id'`,
    );
  }
  // No `param`: the vendor answers with a whole URL, not a token to append, so
  // the only thing to declare is which response field carries it.
  if (page.style === 'next_url' && !page.cursorPath) {
    problems.push(
      `endpoint ${key} next_url paging needs page.cursorPath naming the response field that carries the next-page URL`,
    );
  }
  if ((page.style === 'offset' || page.style === 'page') && !page.param) {
    problems.push(`endpoint ${key} ${page.style} paging needs page.param`);
  }
  if (page.size !== undefined && (!Number.isInteger(page.size) || page.size < 1)) {
    problems.push(`endpoint ${key} page.size must be a positive integer`);
  }
  if (page.firstPage !== undefined) {
    if (page.style !== 'page') {
      problems.push(
        `endpoint ${key} page.firstPage only applies to page style (got ${page.style})`,
      );
    }
    if (page.firstPage !== 0 && page.firstPage !== 1) {
      problems.push(
        `endpoint ${key} page.firstPage must be 0 or 1 (got ${JSON.stringify(page.firstPage)})`,
      );
    }
  }
}

function checkEntity(
  key: string,
  ent: EntityMapSpec,
  endpointKeys: Set<string>,
  problems: string[],
): void {
  if (!canonicalEntities.includes(key)) {
    problems.push(
      `entity ${key} is not canonical (expected one of ${canonicalEntities.join(', ')})`,
    );
    return;
  }
  if (!ent || typeof ent !== 'object') {
    problems.push(`entity ${key} must be an object`);
    return;
  }
  if (!ent.from || !endpointKeys.has(ent.from)) {
    problems.push(
      `entity ${key}.from must name a declared endpoint (got ${JSON.stringify(ent.from)})`,
    );
  }

  const map = ent.map ?? {};
  const transforms = ent.transforms ?? {};
  const unmapped = ent.unmapped ?? {};
  const { required, all } = canonicalFieldsFor(key);

  for (const [field, name] of Object.entries(transforms)) {
    if (!TRANSFORM_NAMES.includes(name)) {
      problems.push(
        `entity ${key}.transforms.${field} names "${name}", which is not in the shared registry ` +
          `(have: ${TRANSFORM_NAMES.join(', ')})`,
      );
    }
  }

  for (const [field, reason] of Object.entries(unmapped)) {
    const r = typeof reason === 'string' ? reason.trim() : '';
    if (r.length < 12 || FILLER_REASONS.has(r.toLowerCase())) {
      problems.push(
        `entity ${key}.unmapped.${field} needs a real reason, not ${JSON.stringify(reason)}`,
      );
    }
    if (required.includes(field)) {
      problems.push(`entity ${key}.${field} is required and cannot be declared unmapped`);
    }
  }

  // The completeness rule, and the reason this file exists. `map` and
  // `transforms` may carry the same field (the path says where the value lives,
  // the transform how to read it, which is how money declares its unit), but a
  // field `unmapped` says carries nothing cannot also be carried.
  for (const field of all) {
    const carried = Object.hasOwn(map, field) || Object.hasOwn(transforms, field);
    const declaredEmpty = Object.hasOwn(unmapped, field);
    if (!carried && !declaredEmpty) {
      problems.push(
        `entity ${key}.${field} is unaccounted for: map it, transform it, or declare it unmapped with a reason`,
      );
    } else if (carried && declaredEmpty) {
      problems.push(
        `entity ${key}.${field} appears in more than one place: unmapped says it carries nothing while map/transforms carry it`,
      );
    }
  }

  for (const field of Object.keys(map)) {
    if (!all.includes(field)) problems.push(`entity ${key}.map.${field} is not a canonical field`);
  }
}

/**
 * A spec must either declare entities or say, in a sentence, why it has none.
 *
 * Silence stays rejected, which is the whole point: the old rule ("at least one
 * entity is required") gave a connector whose records are not canonical exactly
 * two ways to ship, and both were lies. A bank feed has no gift and no
 * constituent in it, so declaring one would file payroll under fundraising, and
 * having no spec at all means nothing declares the connector's endpoints,
 * paging or credential names.
 *
 * Declaring BOTH is rejected rather than merged. `noCanonicalEntities` is a
 * statement about the connector, not about one awkward field, and allowing it
 * beside a mapped entity would turn it into a way to drop that field from the
 * completeness check, which is the rule this file exists to enforce.
 */
function checkEntityPresence(
  spec: ConnectorSpec,
  entities: Record<string, EntityMapSpec>,
  problems: string[],
): void {
  const declared = Object.keys(entities).length > 0;
  const excuse = spec.noCanonicalEntities;

  if (excuse === undefined) {
    if (!declared) {
      problems.push(
        'at least one entity is required, or noCanonicalEntities must say why this ' +
          'connector maps to none',
      );
    }
    return;
  }

  const reason = typeof excuse === 'string' ? excuse.trim() : '';
  if (reason.length < 40 || FILLER_REASONS.has(reason.toLowerCase())) {
    problems.push(
      'noCanonicalEntities needs a real sentence naming what the connector returns and why ' +
        `no canonical object fits it (got ${JSON.stringify(excuse)})`,
    );
  }
  if (declared) {
    problems.push(
      `noCanonicalEntities is declared alongside ${Object.keys(entities).join(', ')}; it is a ` +
        'statement that the connector maps to none, not a way to excuse one field',
    );
  }
}

/**
 * Validate a connector spec and return it frozen.
 *
 * Throws `SpecError` listing every problem at once rather than the first, so an
 * author fixes a spec in one pass instead of playing whack-a-mole.
 */
export function defineConnector(spec: ConnectorSpec): Readonly<ConnectorSpec> {
  const problems: string[] = [];

  checkIdentity(spec, problems);
  checkCredentials(spec, problems);
  checkAuth(spec, problems);

  const endpoints = spec.endpoints ?? {};
  const endpointKeys = new Set(Object.keys(endpoints));
  if (endpointKeys.size === 0) problems.push('at least one endpoint is required');
  for (const [key, ep] of Object.entries(endpoints)) checkEndpoint(key, ep, problems);

  const entities = spec.entities ?? {};
  checkEntityPresence(spec, entities, problems);
  for (const [key, ent] of Object.entries(entities)) {
    checkEntity(key, ent, endpointKeys, problems);
  }

  if (spec.freshness) {
    if (spec.freshness.probe !== 'max_updated_at') {
      problems.push(
        `freshness.probe must be 'max_updated_at' (got ${JSON.stringify(spec.freshness.probe)})`,
      );
    }
    if (!Object.hasOwn(entities, spec.freshness.entity)) {
      problems.push(
        `freshness.entity must name a declared entity (got ${JSON.stringify(spec.freshness.entity)})`,
      );
    }
    if (!Number.isInteger(spec.freshness.ttlMinutes) || spec.freshness.ttlMinutes < 1) {
      problems.push('freshness.ttlMinutes must be a positive integer');
    }
  }

  for (const op of spec.writeOperations ?? []) {
    if (typeof op !== 'string' || !op.trim())
      problems.push('writeOperations entries must be non-empty strings');
  }

  if (problems.length > 0) throw new SpecError(spec.slug ?? '(no slug)', problems);
  return Object.freeze(spec);
}

export { SpecError };
