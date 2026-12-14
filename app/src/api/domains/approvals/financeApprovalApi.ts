import api from '@api/client';
import type { ApiResponse } from '../../apiClientTypes';
import type {
  FinanceApprovalEntityType,
  FinanceApprovalPolicy,
  FinanceApprovalState,
  FinanceApprovalSubject,
  RecordFinanceApprovalParams,
  SetFinanceApprovalPolicyParams,
} from './financeApprovalTypes';

export const financeApprovalApi = {
  getState: (subject: FinanceApprovalSubject): Promise<ApiResponse<FinanceApprovalState>> =>
    api.rpc('get_finance_approval_state', {
      p_nonprofit_id: subject.nonprofitId,
      p_entity_type: subject.entityType,
      p_entity_id: subject.entityId,
    }),

  recordDecision: (
    params: RecordFinanceApprovalParams,
  ): Promise<ApiResponse<FinanceApprovalState>> =>
    api.rpc('record_finance_approval', {
      p_nonprofit_id: params.nonprofitId,
      p_entity_type: params.entityType,
      p_entity_id: params.entityId,
      p_expected_revision: params.expectedRevision,
      p_expected_content_hash: params.expectedContentHash,
      p_expected_policy_revision: params.expectedPolicyRevision,
      p_expected_policy_hash: params.expectedPolicyHash,
      p_decision: params.decision,
      p_notes: params.note ?? null,
    }),

  getPolicy: (
    nonprofitId: string,
    entityType: FinanceApprovalEntityType,
  ): Promise<ApiResponse<FinanceApprovalPolicy>> =>
    api.rpc('get_finance_approval_policy', {
      p_nonprofit_id: nonprofitId,
      p_entity_type: entityType,
    }),

  setPolicy: (
    params: SetFinanceApprovalPolicyParams,
  ): Promise<ApiResponse<FinanceApprovalPolicy>> =>
    api.rpc('set_finance_approval_policy', {
      p_nonprofit_id: params.nonprofitId,
      p_entity_type: params.entityType,
      p_currency: params.currency,
      p_threshold_minor_units: params.thresholdMinorUnits,
      p_required_approvals: params.requiredApprovals,
      p_expected_policy_revision: params.expectedPolicyRevision,
    }),
};
