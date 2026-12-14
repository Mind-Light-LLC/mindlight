import { api } from '../client';

/**
 * Data module for program field channels (`program_field_channels`).
 *
 * A field channel connects a program to a field worker's phone: when that number
 * texts the Mind Light messaging number, the inbound Edge handler resolves this
 * enrollment and lands the message in the program's tools. This is the persistent
 * successor to the mms-inventory env route map; the workspace manages enrollments
 * here, the Edge resolver reads them with the service role.
 *
 * Reads and writes go direct through the user-session client under RLS (org
 * membership scoped). There is NO service-role path here: every operation runs as
 * the signed-in user, so the table's RLS policies are the authority. Phone PII is
 * never exposed beyond the org team.
 */

/**
 * Interim row type for `program_field_channels`. Added by this slice's migration
 * but not yet in the generated `Database` type; once `npm run types:supabase`
 * runs, replace with `Database['public']['Tables']['program_field_channels']['Row']`.
 */
export interface ProgramFieldChannel {
  id: string;
  nonprofit_id: string;
  program_id: string;
  module_id: string | null;
  module_type: string | null;
  worker_name: string;
  worker_role: string | null;
  phone_e164: string;
  channel: string;
  profile_id: string | null;
  active: boolean;
  consent_at: string | null;
  verified_at: string | null;
  last_message_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateProgramFieldChannelInput {
  nonprofit_id: string;
  program_id: string;
  worker_name: string;
  phone_e164: string;
  module_id?: string | null;
  module_type?: string | null;
  worker_role?: string | null;
  channel?: string;
  /** The enrolling org attests the worker consented to be messaged. */
  consent?: boolean;
}

export interface UpdateProgramFieldChannelPatch {
  worker_name?: string;
  worker_role?: string | null;
  module_id?: string | null;
  module_type?: string | null;
  active?: boolean;
}

export interface ProgramFieldChannelsResult {
  data: ProgramFieldChannel[];
  error: { message: string } | null;
}
export interface ProgramFieldChannelResult {
  data: ProgramFieldChannel | null;
  error: { message: string } | null;
}
export interface ProgramFieldChannelDeleteResult {
  error: { message: string } | null;
}

type ErrorShape = { message: string } | null;

/**
 * Structurally-typed view of the query builder for the not-yet-generated table.
 * Localized casts only (no `any`); remove when the generated type lands.
 */
interface ChannelSelect {
  eq(column: string, value: unknown): ChannelSelect;
  is(column: string, value: null): ChannelSelect;
  order(
    column: string,
    options: { ascending: boolean },
  ): ChannelSelect & PromiseLike<{ data: unknown; error: ErrorShape }>;
}
interface ChannelSingle {
  single(): PromiseLike<{ data: unknown; error: ErrorShape }>;
}
interface ChannelInsert {
  select(columns: string): ChannelSingle;
}
interface ChannelUpdate {
  eq(column: string, value: string): { select(columns: string): ChannelSingle };
}
interface ChannelDelete {
  eq(column: string, value: string): PromiseLike<{ error: ErrorShape }>;
}
interface ChannelTable {
  select(columns: string): ChannelSelect;
  insert(values: Record<string, unknown>): ChannelInsert;
  update(values: Record<string, unknown>): ChannelUpdate;
  delete(): ChannelDelete;
}
interface ChannelsClient {
  from(table: string): ChannelTable;
}

const TABLE = 'program_field_channels';
const COLUMNS =
  'id, nonprofit_id, program_id, module_id, module_type, worker_name, worker_role, phone_e164, channel, profile_id, active, consent_at, verified_at, last_message_at, created_by, created_at, updated_at';

function asRows(data: unknown): ProgramFieldChannel[] {
  return Array.isArray(data) ? (data as ProgramFieldChannel[]) : [];
}
function asRow(data: unknown): ProgramFieldChannel | null {
  return data && typeof data === 'object' ? (data as ProgramFieldChannel) : null;
}

async function currentUserId(): Promise<string | null> {
  const auth = await api.supabase.auth.getUser();
  return auth.data.user?.id ?? null;
}
function client(): ChannelsClient {
  return api.supabase as unknown as ChannelsClient;
}

/** Normalize a phone to E.164-ish digits (strip formatting, keep a leading +). */
export function normalizeFieldPhone(raw: string): string {
  return raw
    .replace('whatsapp:', '')
    .trim()
    .replace(/[^\d+]/g, '');
}

/**
 * Active (non-deleted) field-worker enrollments for one program, newest first.
 * Read under RLS; empty when signed out or missing ids.
 */
export async function listFieldChannels(programId: string): Promise<ProgramFieldChannelsResult> {
  const userId = await currentUserId();
  if (!userId || !programId) return { data: [], error: null };
  const res = await client()
    .from(TABLE)
    .select(COLUMNS)
    .eq('program_id', programId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });
  return { data: asRows(res.data), error: res.error };
}

/**
 * Enroll a field worker's phone in a program. `created_by` is set to the current
 * user so the RLS insert policy passes; the phone is normalized to E.164. Consent
 * is recorded at creation (the org attests it) since the inbound handlers do not
 * yet capture STOP/START keywords.
 */
export async function createFieldChannel(
  input: CreateProgramFieldChannelInput,
): Promise<ProgramFieldChannelResult> {
  const userId = await currentUserId();
  if (!userId) return { data: null, error: { message: 'Not signed in' } };
  const nowIso = new Date().toISOString();
  const res = await client()
    .from(TABLE)
    .insert({
      nonprofit_id: input.nonprofit_id,
      program_id: input.program_id,
      module_id: input.module_id ?? null,
      module_type: input.module_type ?? null,
      worker_name: input.worker_name,
      worker_role: input.worker_role ?? null,
      phone_e164: normalizeFieldPhone(input.phone_e164),
      channel: input.channel ?? 'sms',
      consent_at: input.consent === false ? null : nowIso,
      // Enroll PAUSED: a new number does not route inbound until a teammate
      // deliberately activates it, so a mistyped or unverified number cannot
      // capture that number's texts. Activation is the review gate until phone
      // OTP verification lands (verified_at stays null for now).
      active: false,
      created_by: userId,
    })
    .select(COLUMNS)
    .single();
  return { data: asRow(res.data), error: res.error };
}

/** Update an enrollment (rename, retarget module, activate/deactivate) under RLS. */
export async function updateFieldChannel(
  id: string,
  patch: UpdateProgramFieldChannelPatch,
): Promise<ProgramFieldChannelResult> {
  const userId = await currentUserId();
  if (!userId || !id) return { data: null, error: { message: 'Not signed in' } };
  const values: Record<string, unknown> = {};
  if (patch.worker_name !== undefined) values.worker_name = patch.worker_name;
  if (patch.worker_role !== undefined) values.worker_role = patch.worker_role;
  if (patch.module_id !== undefined) values.module_id = patch.module_id;
  if (patch.module_type !== undefined) values.module_type = patch.module_type;
  if (patch.active !== undefined) values.active = patch.active;
  const res = await client().from(TABLE).update(values).eq('id', id).select(COLUMNS).single();
  return { data: asRow(res.data), error: res.error };
}

/**
 * Soft-delete an enrollment (sets deleted_at + active=false) so history and the
 * message log survive; the number is freed for re-enrollment.
 */
export async function removeFieldChannel(id: string): Promise<ProgramFieldChannelDeleteResult> {
  const userId = await currentUserId();
  if (!userId || !id) return { error: { message: 'Not signed in' } };
  const res = await client()
    .from(TABLE)
    .update({ deleted_at: new Date().toISOString(), active: false })
    .eq('id', id)
    .select(COLUMNS)
    .single();
  return { error: res.error };
}

export const programFieldChannelsApi = {
  list: listFieldChannels,
  create: createFieldChannel,
  update: updateFieldChannel,
  remove: removeFieldChannel,
  normalizePhone: normalizeFieldPhone,
};
