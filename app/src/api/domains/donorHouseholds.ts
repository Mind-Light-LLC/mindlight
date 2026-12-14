import { api } from '../client';

/**
 * Data module for donor households, household membership, and donation soft
 * credits (`donor_households`, `donor_household_members`,
 * `donation_soft_credits`).
 *
 * A household groups the humans an org should treat as one giving unit, so a
 * couple is thanked once instead of twice. A soft credit records that a person
 * deserves relationship credit for a gift someone else wrote the check for (a
 * matching gift, a donor-advised fund, a family foundation).
 *
 * ATTRIBUTION IS NOT MONEY. Nothing in this module writes to `public.donations`
 * or to any financial figure. A soft credit is a row alongside the gift; the
 * gift itself is never read back, never amended, and never re-totalled. The
 * rollup that keeps a household from counting one gift twice lives in
 * `src/features/donors/donor-households/householdModel.ts`, not here.
 *
 * THE DONOR KEY. There is no donors table. `donor_key` is the aggregate identity
 * the directory derives in `src/features/donors/hooks/useDonorList.ts`:
 * lowercased trimmed email, else `name:<lowercased trimmed name>`, else
 * `anonymous`, else `crm_<id>` for a contact with no gifts. `crm_contact_id` is
 * an optional pointer, not a foreign key, because most donors have no contact row.
 *
 * Reads and writes go direct through the user-session client under RLS (org
 * membership scoped). There is NO service-role path here: every operation runs
 * as the signed-in user, so the tables' per-verb policies
 * (`_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin()`)
 * are the authority. `tenant_id` is a generated column and is never written by
 * this module. Deletes are real deletes so a removed household leaves no
 * residue; reads still filter `deleted_at is null` so a row soft-deleted by any
 * other path stays hidden.
 */

/**
 * Interim row types. These three tables are added by the migration in this slice
 * and are not applied to the linked project yet, so they are absent from the
 * generated `Database` type. Once the migration is applied and
 * `npm run types:supabase` regenerates, replace these with
 * `Database['public']['Tables']['<table>']['Row']`.
 *
 * TODO: npm run types:supabase (then swap these local types for the generated Rows)
 */
export interface DonorHousehold {
  id: string;
  nonprofit_id: string;
  name: string;
  /** The member who is the salutation and mailing target. Not a constraint. */
  primary_donor_key: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DonorHouseholdMember {
  id: string;
  nonprofit_id: string;
  household_id: string;
  donor_key: string;
  crm_contact_id: string | null;
  /** primary | spouse | member. CHECKed on the table. */
  member_role: string;
  created_at: string;
}

export interface DonationSoftCredit {
  id: string;
  nonprofit_id: string;
  donation_id: string;
  donor_key: string;
  crm_contact_id: string | null;
  /** Null means the whole gift is attributed; the UI states that in words. */
  amount: number | null;
  /** matching_gift | solicited | household | other. CHECKed on the table. */
  credit_reason: string;
  created_by: string | null;
  created_at: string;
}

export interface CreateDonorHouseholdInput {
  nonprofit_id: string;
  name: string;
  primary_donor_key?: string | null;
}

export interface UpdateDonorHouseholdPatch {
  name?: string;
  primary_donor_key?: string | null;
}

export interface AddDonorHouseholdMemberInput {
  nonprofit_id: string;
  household_id: string;
  donor_key: string;
  crm_contact_id?: string | null;
  member_role?: string;
}

export interface CreateDonationSoftCreditInput {
  nonprofit_id: string;
  donation_id: string;
  donor_key: string;
  crm_contact_id?: string | null;
  amount?: number | null;
  credit_reason: string;
}

type ErrorShape = { message: string } | null;
type Payload = Record<string, unknown>;
export interface MutationResult {
  error: ErrorShape;
}

/**
 * Structurally-typed view of the supabase query builder for the not-yet-typed
 * tables. Localized structural types only (no `any`); delete when the generated
 * types land.
 */
interface Chain extends PromiseLike<{ data: unknown; error: ErrorShape }> {
  eq(column: string, value: string): Chain;
  is(column: string, value: null): Chain;
  order(column: string, options: { ascending: boolean }): Chain;
  select(columns: string): Chain;
  single(): PromiseLike<{ data: unknown; error: ErrorShape }>;
}
interface TableRef {
  select(columns: string): Chain;
  insert(values: Payload): Chain;
  update(values: Payload): Chain;
  delete(): Chain;
}
interface HouseholdsClient {
  from(table: string): TableRef;
}

const HOUSEHOLDS = 'donor_households';
const MEMBERS = 'donor_household_members';
const SOFT_CREDITS = 'donation_soft_credits';

const HOUSEHOLD_COLUMNS =
  'id, nonprofit_id, name, primary_donor_key, created_by, created_at, updated_at';
const MEMBER_COLUMNS =
  'id, nonprofit_id, household_id, donor_key, crm_contact_id, member_role, created_at';
const SOFT_CREDIT_COLUMNS =
  'id, nonprofit_id, donation_id, donor_key, crm_contact_id, amount, credit_reason, created_by, created_at';

function client(): HouseholdsClient {
  return api.supabase as unknown as HouseholdsClient;
}

function asRows<T>(data: unknown): T[] {
  return Array.isArray(data) ? (data as T[]) : [];
}

function asRow<T>(data: unknown): T | null {
  return data && typeof data === 'object' ? (data as T) : null;
}

async function currentUserId(): Promise<string | null> {
  const auth = await api.supabase.auth.getUser();
  return auth.data.user?.id ?? null;
}

/**
 * Every live row of one table for one org, oldest first. `deleted_at is null`
 * is applied on every read so a soft-deleted row never reaches a rollup.
 */
async function listForOrg<T>(
  table: string,
  columns: string,
  nonprofitId: string,
): Promise<{ data: T[]; error: ErrorShape }> {
  if (!nonprofitId) return { data: [], error: null };
  const res = await client()
    .from(table)
    .select(columns)
    .eq('nonprofit_id', nonprofitId)
    .is('deleted_at', null)
    .order('created_at', { ascending: true });
  return { data: asRows<T>(res.data), error: res.error };
}

export function listDonorHouseholds(
  nonprofitId: string,
): Promise<{ data: DonorHousehold[]; error: ErrorShape }> {
  return listForOrg<DonorHousehold>(HOUSEHOLDS, HOUSEHOLD_COLUMNS, nonprofitId);
}

export function listDonorHouseholdMembers(
  nonprofitId: string,
): Promise<{ data: DonorHouseholdMember[]; error: ErrorShape }> {
  return listForOrg<DonorHouseholdMember>(MEMBERS, MEMBER_COLUMNS, nonprofitId);
}

export function listDonationSoftCredits(
  nonprofitId: string,
): Promise<{ data: DonationSoftCredit[]; error: ErrorShape }> {
  return listForOrg<DonationSoftCredit>(SOFT_CREDITS, SOFT_CREDIT_COLUMNS, nonprofitId);
}

/** Create one household. `created_by` is the signed-in user, for provenance. */
export async function createDonorHousehold(
  input: CreateDonorHouseholdInput,
): Promise<{ data: DonorHousehold | null; error: ErrorShape }> {
  const userId = await currentUserId();
  if (!userId) return { data: null, error: { message: 'Not signed in' } };
  if (!input.nonprofit_id || !input.name.trim()) {
    return { data: null, error: { message: 'A household needs an organization and a name' } };
  }
  const res = await client()
    .from(HOUSEHOLDS)
    .insert({
      nonprofit_id: input.nonprofit_id,
      name: input.name.trim(),
      primary_donor_key: input.primary_donor_key ?? null,
      created_by: userId,
    })
    .select(HOUSEHOLD_COLUMNS)
    .single();
  return { data: asRow<DonorHousehold>(res.data), error: res.error };
}

/** Rename a household, or point it at a different primary member. */
export async function updateDonorHousehold(
  id: string,
  patch: UpdateDonorHouseholdPatch,
): Promise<MutationResult> {
  const userId = await currentUserId();
  if (!userId || !id) return { error: { message: 'Not signed in' } };
  const values: Payload = {};
  if (patch.name !== undefined) {
    if (!patch.name.trim()) return { error: { message: 'A household needs a name' } };
    values.name = patch.name.trim();
  }
  if (patch.primary_donor_key !== undefined) values.primary_donor_key = patch.primary_donor_key;
  if (Object.keys(values).length === 0) return { error: null };
  const res = await client().from(HOUSEHOLDS).update(values).eq('id', id);
  return { error: res.error };
}

/**
 * Delete a household. `on delete cascade` removes its membership rows and
 * nothing else: no donation, no contact, and no soft credit is affected, because
 * a soft credit references the gift and the person, never the household.
 */
export async function deleteDonorHousehold(id: string): Promise<MutationResult> {
  const userId = await currentUserId();
  if (!userId || !id) return { error: { message: 'Not signed in' } };
  const res = await client().from(HOUSEHOLDS).delete().eq('id', id);
  return { error: res.error };
}

/** Add one donor to a household. The unique index refuses a duplicate member. */
export async function addDonorHouseholdMember(
  input: AddDonorHouseholdMemberInput,
): Promise<{ data: DonorHouseholdMember | null; error: ErrorShape }> {
  const userId = await currentUserId();
  if (!userId) return { data: null, error: { message: 'Not signed in' } };
  if (!input.nonprofit_id || !input.household_id || !input.donor_key) {
    return { data: null, error: { message: 'Missing household or donor' } };
  }
  const res = await client()
    .from(MEMBERS)
    .insert({
      nonprofit_id: input.nonprofit_id,
      household_id: input.household_id,
      donor_key: input.donor_key,
      crm_contact_id: input.crm_contact_id ?? null,
      member_role: input.member_role ?? 'member',
    })
    .select(MEMBER_COLUMNS)
    .single();
  return { data: asRow<DonorHouseholdMember>(res.data), error: res.error };
}

/** Change a member's descriptive role. Who is PRIMARY lives on the household. */
export async function updateDonorHouseholdMemberRole(
  id: string,
  memberRole: string,
): Promise<MutationResult> {
  const userId = await currentUserId();
  if (!userId || !id) return { error: { message: 'Not signed in' } };
  const res = await client().from(MEMBERS).update({ member_role: memberRole }).eq('id', id);
  return { error: res.error };
}

/** Remove one person from a household. Their gifts and contact row are untouched. */
export async function removeDonorHouseholdMember(id: string): Promise<MutationResult> {
  const userId = await currentUserId();
  if (!userId || !id) return { error: { message: 'Not signed in' } };
  const res = await client().from(MEMBERS).delete().eq('id', id);
  return { error: res.error };
}

/**
 * Record a soft credit. This writes ONE row to `donation_soft_credits`. It does
 * not touch the donation, so no financial total anywhere changes as a result.
 */
export async function createDonationSoftCredit(
  input: CreateDonationSoftCreditInput,
): Promise<{ data: DonationSoftCredit | null; error: ErrorShape }> {
  const userId = await currentUserId();
  if (!userId) return { data: null, error: { message: 'Not signed in' } };
  if (!input.nonprofit_id || !input.donation_id || !input.donor_key) {
    return { data: null, error: { message: 'A soft credit needs a gift and a person' } };
  }
  const res = await client()
    .from(SOFT_CREDITS)
    .insert({
      nonprofit_id: input.nonprofit_id,
      donation_id: input.donation_id,
      donor_key: input.donor_key,
      crm_contact_id: input.crm_contact_id ?? null,
      amount: input.amount ?? null,
      credit_reason: input.credit_reason,
      created_by: userId,
    })
    .select(SOFT_CREDIT_COLUMNS)
    .single();
  return { data: asRow<DonationSoftCredit>(res.data), error: res.error };
}

/** Remove a soft credit. Corrections are a delete plus a new row. */
export async function deleteDonationSoftCredit(id: string): Promise<MutationResult> {
  const userId = await currentUserId();
  if (!userId || !id) return { error: { message: 'Not signed in' } };
  const res = await client().from(SOFT_CREDITS).delete().eq('id', id);
  return { error: res.error };
}
