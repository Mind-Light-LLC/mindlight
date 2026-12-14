/**
 * Who is the same person in a donor import, and how a contact row is written
 * without inventing an email to key it on (T262).
 *
 * The importers used to write `<provider>_<id>@mindlight.local` for a donor with
 * no email, so the (nonprofit_id, email) upsert had a key; on the CSV path the
 * id was the GIFT row's, so an email-less donor with three gifts became three
 * contacts. Now no email is stored as null (NULLs never collide under the
 * unique index, so they never dedupe either) and the person is found by the
 * source's own id: a person-level identity first, then a real email, then the
 * row itself (a name never joins rows). No `any`. No em dashes.
 */

/** The domain every importer-invented address used. Never written again. */
export const PLACEHOLDER_EMAIL_DOMAIN = '@mindlight.local';

/** Identity types that name an imported ROW (a gift line), not a person. */
const ROW_LEVEL_TYPES: ReadonlySet<string> = new Set(['import_row']);

function text(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** True for an address an importer made up rather than one the donor gave. */
export function isPlaceholderEmail(value: unknown): boolean {
  const email = text(value);
  return email !== null && email.toLowerCase().endsWith(PLACEHOLDER_EMAIL_DOMAIN);
}

/** The donor's real email, trimmed, or null. An invented address reads as none. */
export function realEmail(value: unknown): string | null {
  const email = text(value);
  if (!email || !email.includes('@') || isPlaceholderEmail(email)) return null;
  return email;
}

export interface ImportIdentity {
  external_id?: unknown;
  external_type?: unknown;
}

export interface IdentityBearer {
  email?: unknown;
  identities?: readonly ImportIdentity[] | null;
}

/**
 * The one identity rule. Every payload of the same person returns the same
 * key; a payload that names nobody returns null and is its own contact.
 */
export function identityKey(donor: IdentityBearer | null | undefined): string | null {
  if (!donor) return null;
  const identities = donor.identities ?? [];
  for (const identity of identities) {
    const type = text(identity.external_type) ?? 'contact';
    const id = text(identity.external_id);
    if (id && !ROW_LEVEL_TYPES.has(type)) return `id:${type}:${id}`;
  }
  const email = realEmail(donor.email);
  if (email) return `email:${email.toLowerCase()}`;
  for (const identity of identities) {
    const type = text(identity.external_type) ?? 'contact';
    const id = text(identity.external_id);
    if (id) return `row:${type}:${id}`;
  }
  return null;
}

export interface ImportContactPlan {
  /** Contacts this batch resolves to: distinct keys plus each keyless donor. */
  contactCount: number;
  /** Index-aligned with the input; null where the item carries no donor. */
  contactSlot: (string | null)[];
}

/**
 * Preview of a batch under `identityKey`: how many contacts it writes and
 * which contact slot each item lands in. The write path resolves contacts by
 * the same key, so this count is the number of contacts written.
 */
export function planImportContacts(
  donors: readonly (IdentityBearer | null | undefined)[],
): ImportContactPlan {
  const slots = new Set<string>();
  const contactSlot = donors.map((donor, index) => {
    if (!donor) return null;
    const slot = identityKey(donor) ?? `keyless:${index}`;
    slots.add(slot);
    return slot;
  });
  return { contactCount: slots.size, contactSlot };
}

export type ContactRow = Record<string, unknown>;

export interface ContactWritePlan {
  /** Rows already in the workspace, matched by source id; carry their `id`. */
  updates: ContactRow[];
  /**
   * Matched rows that arrived with no email. They carry no `email` key at all,
   * so the update leaves whatever address the record holds. Clearing addresses
   * an earlier sync invented is a separate cleanup, not a side effect of a sync.
   */
  updatesKeepingEmail: ContactRow[];
  /** New rows with a real email, deduped by (nonprofit_id, email) and upserted on it. */
  emailUpserts: ContactRow[];
  /** New rows with no email: plain inserts, nothing to collide on. */
  inserts: ContactRow[];
}

/**
 * Split connector contact rows by how each must be written. A row whose source
 * id is already in the workspace is updated by primary key, and never touches
 * the stored email when the source sent none. A new row is upserted on its
 * real email, or inserted when it has none. Rows that repeat a source id
 * within the batch collapse to the last one. New rows that share an email
 * (different source ids for one address) collapse to the last one too, so the
 * single email upsert never targets the same conflict tuple twice in one
 * statement.
 */
export function planContactRowWrites(
  rows: readonly ContactRow[],
  externalIdOf: (row: ContactRow) => string | null,
  existingIdByExternalId: ReadonlyMap<string, string>,
): ContactWritePlan {
  const bySourceId = new Map<string, ContactRow>();
  const unkeyed: ContactRow[] = [];
  for (const row of rows) {
    const sourceId = text(externalIdOf(row));
    if (sourceId) bySourceId.set(sourceId, row);
    else unkeyed.push(row);
  }

  const plan: ContactWritePlan = {
    updates: [],
    updatesKeepingEmail: [],
    emailUpserts: [],
    inserts: [],
  };
  for (const [sourceId, row] of bySourceId) {
    const existingId = existingIdByExternalId.get(sourceId);
    const clean = { ...row, email: realEmail(row.email) };
    if (existingId && clean.email) plan.updates.push({ ...clean, id: existingId });
    else if (existingId) {
      const keep: ContactRow = { ...clean, id: existingId };
      delete keep.email;
      plan.updatesKeepingEmail.push(keep);
    } else if (clean.email) plan.emailUpserts.push(clean);
    else plan.inserts.push(clean);
  }
  for (const row of unkeyed) {
    const clean = { ...row, email: realEmail(row.email) };
    if (clean.email) plan.emailUpserts.push(clean);
    else plan.inserts.push(clean);
  }
  // Two new contacts can share one email when a source has different ids for
  // the same person (a couple on one address, a shared org mailbox). A single
  // PostgREST upsert runs as one INSERT ... ON CONFLICT (nonprofit_id, email)
  // DO UPDATE; two rows resolving to the same conflict tuple in one statement
  // raise SQLSTATE 21000 and fail the whole batch. Collapse to one row per
  // (nonprofit_id, email), last write wins, mirroring bySourceId. The email is
  // matched case-insensitively, as identityKey already matches a person.
  const byEmail = new Map<string, ContactRow>();
  for (const row of plan.emailUpserts) {
    byEmail.set(`${String(row.nonprofit_id ?? '')}\u0000${String(row.email).toLowerCase()}`, row);
  }
  plan.emailUpserts = [...byEmail.values()];
  return plan;
}

interface WriteResult {
  error: { message: string } | null;
}

/** The slice of a Supabase client `writeContactRows` uses. */
export interface ContactRowsClient {
  from(table: 'crm_contacts'): {
    upsert(rows: ContactRow[], options: { onConflict: string }): PromiseLike<WriteResult>;
    insert(rows: ContactRow[]): PromiseLike<WriteResult>;
  };
}

/** Write a plan. Throws on the first failure so a sync never reports a silent loss. */
export async function writeContactRows(
  client: ContactRowsClient,
  plan: ContactWritePlan,
  label: string,
): Promise<void> {
  for (const updates of [plan.updates, plan.updatesKeepingEmail]) {
    if (updates.length === 0) continue;
    const { error } = await client.from('crm_contacts').upsert(updates, { onConflict: 'id' });
    if (error) throw new Error(`${label} contact update failed: ${error.message}`);
  }
  if (plan.emailUpserts.length > 0) {
    const { error } = await client
      .from('crm_contacts')
      .upsert(plan.emailUpserts, { onConflict: 'nonprofit_id,email' });
    if (error) throw new Error(`${label} contact upsert failed: ${error.message}`);
  }
  if (plan.inserts.length > 0) {
    const { error } = await client.from('crm_contacts').insert(plan.inserts);
    if (error) throw new Error(`${label} contact insert failed: ${error.message}`);
  }
}

/** Read every page of a PostgREST select (the server caps a single response). */
export async function fetchAllPages<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: WriteResult['error'] }>,
  pageSize = 1000,
): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await page(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length < pageSize) return all;
  }
}

interface LookupQuery {
  eq(column: string, value: string): LookupQuery;
  not(column: string, operator: string, value: null): LookupQuery;
  range(
    from: number,
    to: number,
  ): PromiseLike<{ data: Array<Record<string, unknown>> | null; error: WriteResult['error'] }>;
}

/** The slice of a Supabase client `loadContactIdsBySourceId` uses. */
export interface ContactLookupClient {
  from(table: 'crm_contacts'): { select(columns: string): LookupQuery };
}

/**
 * Every contact in the workspace that carries a source id in `sourceColumn`
 * (a column such as `lgl_constituent_id`, or a JSON path such as
 * `raw_data->>hubspot_contact_id`), as source id -> contact id. Paged, because
 * a single PostgREST response is capped and an org's donor file is not.
 */
export async function loadContactIdsBySourceId(
  client: ContactLookupClient,
  nonprofitId: string,
  sourceColumn: string,
): Promise<Map<string, string>> {
  const rows = await fetchAllPages((from, to) =>
    client
      .from('crm_contacts')
      .select(`id, source_id:${sourceColumn}`)
      .eq('nonprofit_id', nonprofitId)
      .not(sourceColumn, 'is', null)
      .range(from, to),
  );
  const ids = new Map<string, string>();
  for (const row of rows) {
    const sourceId = text(row.source_id);
    const id = text(row.id);
    if (sourceId && id && !ids.has(sourceId)) ids.set(sourceId, id);
  }
  return ids;
}
