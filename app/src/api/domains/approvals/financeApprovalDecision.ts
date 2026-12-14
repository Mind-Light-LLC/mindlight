import type { ApiResponse } from '../../apiClientTypes';
import { financeApprovalApi } from './financeApprovalApi';
import type {
  FinanceApprovalDecision,
  FinanceApprovalState,
  FinanceApprovalSubject,
} from './financeApprovalTypes';

const refuse = (message: string): ApiResponse<FinanceApprovalState> => ({
  data: null,
  error: new Error(message),
});

/**
 * One-click finance decision for list buttons (bills desk, spend requests).
 *
 * The live trigger `guard_finance_approval_record` refuses a direct `status`
 * or reviewer write on `vendor_invoices` and `expense_requests` for every
 * caller except the table owner, so a button cannot set `status: 'approved'`
 * itself. The only door is `record_finance_approval`, which pins the decision
 * to the revision, content hash and policy the reviewer saw. This reads that
 * state first and records against it; a row edited in between fails with the
 * RPC's own "changed, reload" error rather than approving unseen content.
 *
 * `data.approved` can stay false after an approve when the org's policy needs
 * more than one distinct approver; callers must read it, not assume.
 */
export async function recordFinanceDecision(
  subject: FinanceApprovalSubject,
  decision: FinanceApprovalDecision,
  note?: string,
): Promise<ApiResponse<FinanceApprovalState>> {
  const reason = note?.trim() || undefined;
  if (decision === 'reject' && !reason) return refuse('A rejection needs a reason.');

  const read = await financeApprovalApi.getState(subject);
  if (read.error) return { data: null, error: read.error };
  const state = read.data;
  if (
    !state ||
    state.nonprofit_id !== subject.nonprofitId ||
    state.entity_type !== subject.entityType ||
    state.entity_id !== subject.entityId
  ) {
    return refuse('Approval state does not match this record. Reload before deciding.');
  }
  if (state.block_reason) return refuse(state.block_reason);

  return financeApprovalApi.recordDecision({
    ...subject,
    expectedRevision: state.revision,
    expectedContentHash: state.content_hash,
    expectedPolicyRevision: state.policy_revision,
    expectedPolicyHash: state.policy_hash,
    decision,
    ...(reason ? { note: reason } : {}),
  });
}

/** The row status the RPC leaves behind, for optimistic list updates. */
export function statusAfterDecision(
  state: FinanceApprovalState,
  pendingStatus: 'pending' | 'submitted',
): 'approved' | 'rejected' | 'pending' | 'submitted' {
  if (state.rejected) return 'rejected';
  if (state.approved) return 'approved';
  return pendingStatus;
}
