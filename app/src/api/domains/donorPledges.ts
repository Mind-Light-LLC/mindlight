import { api } from '../client';
import type { Database } from '@/types/supabase';

/**
 * Data module for donor pledges and their installment schedules
 * (`public.pledges` + `public.pledge_installments`).
 *
 * A pledge is a promise of a future gift, split into N dated installments. The
 * donors workspace surface (src/features/donors/donor-pledges) records the
 * promise, shows how much of it has arrived, and records each payment against
 * the installment it settles.
 *
 * Both tables already existed on prod, empty, with RLS on, before this module
 * was written; `financialsApi.listPledges` reads them for contributions
 * receivable. This module adds the donor-side read plus the three write paths,
 * and it is the only place those writes live.
 *
 * ── THREE COLUMNS THIS MODULE MUST NEVER WRITE ──────────────────────────────
 *
 * Introspected 2026-08-05 (`pg_attribute.attgenerated`, see
 * .claude/plans/2026-08-05-donor-commitments/schema-attestation.md):
 *
 *   pledges.tenant_id              GENERATED ALWAYS AS (nonprofit_id) STORED
 *   pledges.balance_amount         GENERATED ALWAYS AS (total_amount - received_amount) STORED
 *   pledge_installments.tenant_id  GENERATED ALWAYS AS (nonprofit_id) STORED
 *
 * Postgres rejects any statement that supplies a value for a generated column,
 * so an insert carrying `tenant_id` fails every single time. `information_schema`
 * reports these as `is_nullable=NO, column_default=NULL`, which reads exactly
 * like "you must supply it", and the generated `Insert` types in
 * src/types/supabase.ts list both as optional-writable, so neither the catalog
 * view nor TypeScript catches the mistake. Only `attgenerated` does. The
 * outstanding balance is therefore the database's job, and it is already doing
 * it: the payment roll-up writes `received_amount` and reads the balance back.
 *
 * ── WHY THE SCHEDULE ARRIVES AS AN ARGUMENT ─────────────────────────────────
 *
 * The caller passes the installment lines rather than the shape parameters
 * (amount / count / frequency). The UI must show the generated schedule for
 * approval BEFORE saving, so it already holds those exact lines; taking them as
 * input makes "what you approved is what was written" structural instead of two
 * generators that have to agree. `buildPledgeSchedule` in the feature's
 * pledgeModel.ts is the single generator, and this module validates what it is
 * handed (see `scheduleProblem`) rather than trusting it.
 *
 * Every call runs as the signed-in user under RLS. There is no service-role path
 * here. The five `_norm` policies on each table gate SELECT, INSERT, UPDATE and
 * DELETE on `_internal.is_member_of_tenant(nonprofit_id) OR
 * _internal.is_platform_admin()`, so all four verbs are covered.
 */

type DbTables = Database['public']['Tables'];

export type PledgeRecord = DbTables['pledges']['Row'];
export type PledgeInstallment = DbTables['pledge_installments']['Row'];

/** A pledge with its schedule attached, oldest installment first. */
export interface PledgeWithInstallments extends PledgeRecord {
  installments: PledgeInstallment[];
}

/** One line of a generated schedule. `dueDate` is a YYYY-MM-DD date string. */
export interface PledgeScheduleLine {
  sequenceNumber: number;
  dueDate: string;
  amount: number;
}

export interface CreateDonorPledgeInput {
  nonprofitId: string;
  /** Display name of the person or org making the promise. */
  donorName: string;
  /** Optional link to a `crm_contacts` row when the donor is already known. */
  crmContactId?: string | null;
  totalAmount: number;
  /** Date the promise was made (YYYY-MM-DD). */
  promisedAt: string;
  campaign?: string | null;
  fund?: string | null;
  /** The exact lines the user approved in the preview. */
  installments: PledgeScheduleLine[];
}

export interface RecordPledgePaymentInput {
  pledgeId: string;
  installmentId: string;
  /** Amount actually received against this installment. */
  amount: number;
  /** Date received (YYYY-MM-DD). */
  receivedOn: string;
}

type ErrorShape = { message: string } | null;

export interface PledgeListResult {
  data: PledgeWithInstallments[];
  error: ErrorShape;
}
export interface PledgeResult {
  data: PledgeWithInstallments | null;
  error: ErrorShape;
}
export interface PledgeWriteResult {
  error: ErrorShape;
}

// ─── Structural view of the query builder ─────────────────────────────
// The shared supabase client is created without the `Database` generic, so its
// builder resolves to `any`. These interfaces re-narrow it locally: no
// `any` enters this module and no call site has to cast a result.

interface Chain extends PromiseLike<{ data: unknown; error: ErrorShape }> {
  select(columns: string): Chain;
  eq(column: string, value: string): Chain;
  in(column: string, values: string[]): Chain;
  is(column: string, value: null): Chain;
  order(column: string, options: { ascending: boolean }): Chain;
  single(): PromiseLike<{ data: unknown; error: ErrorShape }>;
}
interface PledgeTable {
  select(columns: string): Chain;
  insert(values: Record<string, unknown> | Record<string, unknown>[]): Chain;
  update(values: Record<string, unknown>): Chain;
}
interface PledgeClient {
  from(table: string): PledgeTable;
}

function client(): PledgeClient {
  return api.supabase as unknown as PledgeClient;
}

function asPledges(data: unknown): PledgeRecord[] {
  return Array.isArray(data) ? (data as PledgeRecord[]) : [];
}

function asInstallments(data: unknown): PledgeInstallment[] {
  return Array.isArray(data) ? (data as PledgeInstallment[]) : [];
}

function asPledge(data: unknown): PledgeRecord | null {
  return data && typeof data === 'object' ? (data as PledgeRecord) : null;
}

/** Round to whole cents so a float split never drifts past a check constraint. */
function cents(amount: number): number {
  return Math.round((Number(amount) || 0) * 100);
}

/**
 * Reject a schedule that does not describe the pledge it belongs to, before
 * anything is written. Returns a human-readable problem, or null when sound.
 */
function scheduleProblem(input: CreateDonorPledgeInput): string | null {
  const lines = input.installments;
  if (!input.nonprofitId) return 'No organization selected';
  if (!input.donorName.trim()) return 'Add a donor name';
  if (cents(input.totalAmount) <= 0) return 'Pledge amount must be more than zero';
  if (!Array.isArray(lines) || lines.length === 0) return 'A pledge needs at least one installment';
  if (lines.some((l) => cents(l.amount) <= 0)) return 'Every installment must be more than zero';
  if (lines.some((l) => !l.dueDate)) return 'Every installment needs a due date';
  const scheduled = lines.reduce((sum, l) => sum + cents(l.amount), 0);
  if (scheduled !== cents(input.totalAmount)) {
    return 'The installments do not add up to the pledge total';
  }
  return null;
}

/**
 * Every pledge on record for one org, newest promise first, each with its
 * schedule. Soft-deleted pledges and installments are excluded, and nothing
 * else is: `status` is NOT filtered, so a connector can hand back a row reading
 * `cancelled` or `written_off` with `deleted_at` null and it will be listed.
 * That is deliberate (the record stays visible), and it is why the feature's
 * `commitmentTotals` excludes those statuses from committed and outstanding
 * rather than assuming everything here is owed.
 *
 * Empty (not an error) when no org is selected, so a workspace still mounting
 * renders its empty state rather than a failure.
 */
export async function listDonorPledges(nonprofitId?: string): Promise<PledgeListResult> {
  if (!nonprofitId) return { data: [], error: null };

  const pledgeRes = await client()
    .from('pledges')
    .select('*')
    .eq('nonprofit_id', nonprofitId)
    .is('deleted_at', null)
    .order('promised_at', { ascending: false });
  if (pledgeRes.error) return { data: [], error: pledgeRes.error };

  const pledges = asPledges(pledgeRes.data);
  if (pledges.length === 0) return { data: [], error: null };

  const installmentRes = await client()
    .from('pledge_installments')
    .select('*')
    .in(
      'pledge_id',
      pledges.map((p) => p.id),
    )
    .is('deleted_at', null)
    .order('sequence_number', { ascending: true });
  if (installmentRes.error) return { data: [], error: installmentRes.error };

  const bySchedule = new Map<string, PledgeInstallment[]>();
  asInstallments(installmentRes.data).forEach((row) => {
    const bucket = bySchedule.get(row.pledge_id);
    if (bucket) bucket.push(row);
    else bySchedule.set(row.pledge_id, [row]);
  });

  return {
    data: pledges.map((p) => ({ ...p, installments: bySchedule.get(p.id) ?? [] })),
    error: null,
  };
}

/**
 * Create a pledge and write the approved schedule as `pledge_installments` rows.
 *
 * Postgres gives us no client-side transaction, so the two inserts cannot be
 * atomic from here. If the schedule insert fails, the pledge row is soft-deleted
 * on the way out: a pledge with no schedule would render as a promise with no
 * way to pay it, which is worse than no pledge at all. The original failure is
 * what gets returned, never the cleanup's.
 */
export async function createDonorPledge(input: CreateDonorPledgeInput): Promise<PledgeResult> {
  const problem = scheduleProblem(input);
  if (problem) return { data: null, error: { message: problem } };

  const lines = [...input.installments].sort((a, b) => a.sequenceNumber - b.sequenceNumber);
  const finalDue = lines[lines.length - 1]?.dueDate ?? null;

  // tenant_id and balance_amount are GENERATED ALWAYS and are absent on purpose.
  const pledgeRes = await client()
    .from('pledges')
    .insert({
      nonprofit_id: input.nonprofitId,
      donor_name: input.donorName.trim(),
      crm_contact_id: input.crmContactId ?? null,
      total_amount: cents(input.totalAmount) / 100,
      received_amount: 0,
      promised_at: input.promisedAt,
      expected_final_date: finalDue,
      campaign: input.campaign?.trim() || null,
      fund: input.fund?.trim() || null,
      status: 'active',
      source: 'manual',
      source_system: 'mindlight',
    })
    .select('*')
    .single();

  const pledge = asPledge(pledgeRes.data);
  if (pledgeRes.error || !pledge) {
    return { data: null, error: pledgeRes.error ?? { message: 'Could not save the pledge' } };
  }

  const scheduleRes = await client()
    .from('pledge_installments')
    .insert(
      lines.map((line) => ({
        nonprofit_id: input.nonprofitId,
        pledge_id: pledge.id,
        sequence_number: line.sequenceNumber,
        due_date: line.dueDate,
        amount: cents(line.amount) / 100,
        received_amount: 0,
        status: 'scheduled',
        source_system: 'mindlight',
      })),
    )
    .select('*');

  if (scheduleRes.error) {
    await client()
      .from('pledges')
      .update({ deleted_at: new Date().toISOString(), status: 'cancelled' })
      .eq('id', pledge.id);
    return { data: null, error: scheduleRes.error };
  }

  return { data: { ...pledge, installments: asInstallments(scheduleRes.data) }, error: null };
}

/**
 * Record a payment against one installment, then roll the parent pledge up.
 *
 * `pledge_installments_status_check` permits exactly scheduled / received /
 * past_due / written_off, so a payment smaller than the installment amount has
 * no status to move to and stays `scheduled`. "Partly received" is derived in
 * the UI from received_amount, never stored as a status the table forbids.
 *
 * The roll-up re-reads the schedule instead of adding a delta, so a correction
 * to an earlier installment cannot leave the parent drifting. `balance_amount`
 * is generated from what we write here and is never sent.
 */
export async function recordPledgePayment(
  input: RecordPledgePaymentInput,
): Promise<PledgeWriteResult> {
  const paid = cents(input.amount);
  if (paid < 0) return { error: { message: 'A payment cannot be negative' } };
  if (!input.installmentId || !input.pledgeId) return { error: { message: 'Missing pledge' } };

  const currentRes = await client()
    .from('pledge_installments')
    .select('id, amount')
    .eq('id', input.installmentId)
    .single();
  const current = currentRes.data as { amount?: number } | null;
  if (currentRes.error || !current) {
    return { error: currentRes.error ?? { message: 'That installment no longer exists' } };
  }

  const settled = paid >= cents(current.amount ?? 0);
  const updateRes = await client()
    .from('pledge_installments')
    .update({
      received_amount: paid / 100,
      received_at: paid > 0 ? input.receivedOn : null,
      status: settled ? 'received' : 'scheduled',
    })
    .eq('id', input.installmentId);
  if (updateRes.error) return { error: updateRes.error };

  const scheduleRes = await client()
    .from('pledge_installments')
    .select('amount, received_amount')
    .eq('pledge_id', input.pledgeId)
    .is('deleted_at', null);
  if (scheduleRes.error) return { error: scheduleRes.error };

  const rows = scheduleRes.data as { amount?: number; received_amount?: number }[] | null;
  const receivedTotal = (rows ?? []).reduce((sum, r) => sum + cents(r.received_amount ?? 0), 0);
  const scheduledTotal = (rows ?? []).reduce((sum, r) => sum + cents(r.amount ?? 0), 0);

  const rollupRes = await client()
    .from('pledges')
    .update({
      received_amount: receivedTotal / 100,
      status: receivedTotal >= scheduledTotal && scheduledTotal > 0 ? 'fulfilled' : 'active',
    })
    .eq('id', input.pledgeId);
  return { error: rollupRes.error };
}

/**
 * Cancel a pledge. Soft delete on both tables (`deleted_at` exists on each), so
 * the promise and the payments recorded against it stay auditable and simply
 * leave the workspace list. Status moves to `cancelled`, which is one of the
 * four values `pledges_status_check` permits.
 */
export async function cancelDonorPledge(pledgeId: string): Promise<PledgeWriteResult> {
  if (!pledgeId) return { error: { message: 'Missing pledge' } };
  const now = new Date().toISOString();

  const pledgeRes = await client()
    .from('pledges')
    .update({ deleted_at: now, status: 'cancelled' })
    .eq('id', pledgeId);
  if (pledgeRes.error) return { error: pledgeRes.error };

  const scheduleRes = await client()
    .from('pledge_installments')
    .update({ deleted_at: now })
    .eq('pledge_id', pledgeId)
    .is('deleted_at', null);
  return { error: scheduleRes.error };
}
