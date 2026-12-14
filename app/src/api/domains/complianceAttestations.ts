/**
 * Compliance policy attestations, recorded as audit-log entries.
 *
 * The five Form 990 Part VI written-policy questions cannot be derived from any
 * table: no column knows whether a conflict of interest policy exists on paper.
 * They are answered by the organization, and the answer is only worth something
 * if it carries who gave it and when.
 *
 * WHY `audit_logs` RATHER THAN A NEW TABLE. The approval and its audit entry
 * are the same fact, so storing them separately would mean keeping two records
 * in step and having no answer when they disagree. `audit_logs` is already
 * append-only by policy (there is no update policy and no delete policy on it),
 * already scoped to the organization, already the feed the Audit tab reads, and
 * retains for 3650 days. Writing here means an attestation shows up in the
 * existing trail for free, beside every other thing the organization did.
 *
 * Attestations are therefore APPEND ONLY. Changing an answer writes a new row;
 * the old one stays. An attestation somebody can quietly edit is not evidence,
 * and superseding rather than overwriting is what lets a reader see that an
 * answer changed, when, and who changed it.
 *
 * The RLS insert policy pins `user_id` to `auth.uid()`, so a caller can only
 * ever attest as themselves regardless of what this module sends. Reads are
 * scoped to `nonprofit_admins` with an active status, which matches the
 * compliance surface: the tab is `orgAdminOnly` in the rail.
 */

import api from '@api/client';

/** The Part VI questions an organization answers about itself. */
export type CompliancePolicyKind =
  | 'conflict-of-interest'
  | 'whistleblower'
  | 'document-retention'
  | 'return-review'
  | 'compensation-review';

export const COMPLIANCE_POLICY_KINDS: readonly CompliancePolicyKind[] = [
  'conflict-of-interest',
  'whistleblower',
  'document-retention',
  'return-review',
  'compensation-review',
];

/** The action every compliance attestation is written under. */
export const COMPLIANCE_ATTEST_ACTION = 'compliance.policy.attested';

export type ComplianceAttestationRow = {
  id: string;
  policy: CompliancePolicyKind;
  /** Display name captured at write time, so the record reads without a join. */
  attestedByName: string;
  attestedByUserId: string | null;
  attestedAt: string;
  documentUrl: string | null;
  note: string | null;
};

type AuditRow = {
  id: string;
  user_id: string | null;
  created_at: string;
  metadata: unknown;
};

const isPolicyKind = (value: unknown): value is CompliancePolicyKind =>
  typeof value === 'string' && COMPLIANCE_POLICY_KINDS.includes(value as CompliancePolicyKind);

const readString = (source: Record<string, unknown>, key: string): string | null => {
  const value = source[key];
  return typeof value === 'string' && value.length > 0 ? value : null;
};

/**
 * An audit row becomes an attestation only when its metadata names a policy we
 * know. A row that does not is skipped rather than coerced: the action string
 * is shared, and a malformed or future-shaped entry must not turn into an
 * answer the organization never gave.
 */
function toAttestation(row: AuditRow): ComplianceAttestationRow | null {
  const meta = (row.metadata ?? {}) as Record<string, unknown>;
  if (!isPolicyKind(meta.policy)) return null;
  return {
    id: row.id,
    policy: meta.policy,
    attestedByName: readString(meta, 'attestedByName') ?? 'A teammate',
    attestedByUserId: row.user_id,
    attestedAt: row.created_at,
    documentUrl: readString(meta, 'documentUrl'),
    note: readString(meta, 'note'),
  };
}

export const complianceAttestationsApi = {
  /**
   * The CURRENT answer to each policy question, newest first and one per policy.
   *
   * The history is not thrown away, it simply is not what this returns: the
   * whole trail stays readable in the Audit tab under the same action. Reducing
   * to the latest here is what lets the compliance engine take a single answer
   * per question without teaching it about supersession.
   */
  listCurrent: async (
    nonprofitId: string,
  ): Promise<{ data: ComplianceAttestationRow[]; error: Error | null }> => {
    if (!nonprofitId) return { data: [], error: null };

    const { data, error } = await api.supabase
      .from('audit_logs')
      .select('id, user_id, created_at, metadata')
      .eq('nonprofit_id', nonprofitId)
      .eq('action', COMPLIANCE_ATTEST_ACTION)
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) return { data: [], error: new Error(error.message) };

    const latest = new Map<CompliancePolicyKind, ComplianceAttestationRow>();
    for (const row of (data ?? []) as AuditRow[]) {
      const attestation = toAttestation(row);
      // Rows arrive newest first, so the first sighting of a policy is current.
      if (attestation && !latest.has(attestation.policy))
        latest.set(attestation.policy, attestation);
    }

    return { data: [...latest.values()], error: null };
  },

  /**
   * Record an answer. Writes one append-only row; nothing is updated.
   *
   * `userId` must be the signed-in user: the insert policy compares it to
   * `auth.uid()` and rejects anything else, so passing someone else's id fails
   * at the database rather than silently attributing an approval to them.
   */
  attest: async (params: {
    nonprofitId: string;
    userId: string;
    policy: CompliancePolicyKind;
    attestedByName: string;
    documentUrl?: string | null;
    note?: string | null;
  }): Promise<{ error: Error | null }> => {
    const { error } = await api.supabase.from('audit_logs').insert({
      nonprofit_id: params.nonprofitId,
      user_id: params.userId,
      action: COMPLIANCE_ATTEST_ACTION,
      status: 'completed',
      actor_kind: 'user',
      metadata: {
        policy: params.policy,
        attestedByName: params.attestedByName,
        documentUrl: params.documentUrl ?? null,
        note: params.note ?? null,
      },
    });

    return { error: error ? new Error(error.message) : null };
  },
};
