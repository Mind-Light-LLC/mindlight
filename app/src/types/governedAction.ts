/**
 * Governed Action Contract
 *
 * Finite-state machine and audit schema for consequential actions taken by
 * human principals or autonomous agents.
 */

export type PrincipalType = 'human_user' | 'internal_agent' | 'independent_agent';

export type ActionStatus =
  | 'proposed'
  | 'simulated'
  | 'policy_blocked'
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'executing'
  | 'executed'
  | 'failed'
  | 'cancelled';

export type ApprovalTier = 'autonomous_green' | 'single_human_amber' | 'dual_control_red';

export type ExecutionRail =
  'internal_db' | 'stripe_connect' | 'quickbooks_online' | 'resend_email' | 'blackbaud';

export interface PolicyEvaluation {
  jurisdiction: string;
  rule_id: string;
  passed: boolean;
  reason?: string;
  evaluated_at: string;
}

export interface GovernedAction {
  id: string;
  nonprofit_id: string;
  tenant_id: string;
  principal_type: PrincipalType;
  principal_id: string;
  conversation_id?: string | null;
  action_verb: string;
  parameters: Record<string, unknown>;
  policy_jurisdiction: string;
  policy_evaluation: Record<string, unknown>;
  simulated_effect: Record<string, unknown>;
  status: ActionStatus;
  approval_tier: ApprovalTier;
  approved_by?: string | null;
  approved_at?: string | null;
  rejection_reason?: string | null;
  execution_rail: ExecutionRail;
  idempotency_key: string;
  remote_reference_id?: string | null;
  remote_acknowledgement: Record<string, unknown>;
  executed_at?: string | null;
  receipt_hash?: string | null;
  source_system: string;
  source_record_id?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface ActionReceipt {
  action_id: string;
  organization_id: string;
  action_verb: string;
  principal: {
    type: PrincipalType;
    id: string;
  };
  approved_by?: string | null;
  approved_at?: string | null;
  execution_rail: ExecutionRail;
  remote_reference_id?: string | null;
  receipt_hash: string;
  created_at: string;
}

/**
 * Returns true if an action has reached a terminal execution state.
 */
export function isTerminalAction(action: GovernedAction): boolean {
  return (
    action.status === 'executed' ||
    action.status === 'failed' ||
    action.status === 'rejected' ||
    action.status === 'cancelled'
  );
}

/**
 * Returns true if an action requires explicit human approval before execution.
 */
export function requiresHumanApproval(action: GovernedAction): boolean {
  return action.approval_tier !== 'autonomous_green';
}
