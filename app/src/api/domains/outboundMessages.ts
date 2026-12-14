import api from '@api/client';

/**
 * Outbound messages: the org-scoped record of an outward communication (donor
 * thank-you, donor update, volunteer confirmation) moving through the approval
 * lifecycle: drafted, staged, approved, sent, failed, cancelled. Slice 1 of
 * the outbound approval card (spec: .claude/plans/2026-08-12-outbound-approval-spine).
 *
 * READ-ONLY by design. The browser roles hold no write grant on this table at
 * all; writes arrive in later slices via Edge functions on the service-role
 * client, the same hardening donations received in 20260811181845. A write
 * helper here would be dead code implying a path that does not exist.
 *
 * TYPING NOTE, temporary by construction (the volunteerSignups.ts precedent).
 * `public.outbound_messages` is created by migration
 * 20260813002733_outbound_messages.sql, committed in this cell and NOT applied
 * to production yet. Migrations reach prod once per batch while cells land
 * continuously, so the table is real in the repo and absent from the generated
 * `Database` type until the batch applies and `npm run types:supabase` runs.
 * The attestation for this cell records it as `pending_migration`. The single
 * cast below is the whole cost: row shapes are declared here by hand, and when
 * the types regenerate this file loses the cast and keeps its interface.
 */

/** Mirrors the kind CHECK constraint in the migration. Keep the two in step. */
export type OutboundMessageKind = 'donor_thank_you' | 'donor_update' | 'volunteer_confirmation';

/** Mirrors the status CHECK constraint in the migration. Keep the two in step. */
export type OutboundMessageStatus =
  'drafted' | 'staged' | 'approved' | 'sent' | 'failed' | 'cancelled';

export interface OutboundMessageRow {
  id: string;
  nonprofit_id: string;
  /** Row-contract tenant key, generated from nonprofit_id in the database. */
  tenant_id: string;
  kind: OutboundMessageKind;
  donation_id: string | null;
  crm_contact_id: string | null;
  profile_id: string | null;
  signup_id: string | null;
  subject: string;
  body: string;
  provenance: Record<string, unknown>;
  status: OutboundMessageStatus;
  created_by: string | null;
  approved_by: string | null;
  approved_at: string | null;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
  /** Soft delete; null = live. Both readers below filter to live rows. */
  deleted_at: string | null;
  source_system: string;
  source_record_id: string | null;
}

/**
 * The one cast. `from()` is typed against the generated Database, which does
 * not know this table yet; see the note at the top of the file.
 */
const outboundTable = () =>
  (
    api.supabase as unknown as {
      from: (t: string) => ReturnType<typeof api.supabase.from>;
    }
  ).from('outbound_messages');

export const outboundMessagesApi = {
  /**
   * Every outbound message for an org, newest first. The optional status
   * filter serves slice 2's pending-approval queue.
   */
  listForNonprofit: async (nonprofitId: string, opts?: { status?: OutboundMessageStatus }) => {
    const base = outboundTable().select('*').eq('nonprofit_id', nonprofitId).is('deleted_at', null);
    const filtered = opts?.status ? base.eq('status', opts.status) : base;
    const { data, error } = await filtered.order('created_at', { ascending: false });

    return { data: (data ?? []) as unknown as OutboundMessageRow[], error };
  },

  /**
   * One message by id. RLS filters rather than errors: an unauthorized or
   * missing id resolves to data null via maybeSingle, and callers treat null
   * as not-found, never as an exception.
   */
  getById: async (id: string) => {
    const { data, error } = await outboundTable()
      .select('*')
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();

    return { data: (data ?? null) as unknown as OutboundMessageRow | null, error };
  },
};
