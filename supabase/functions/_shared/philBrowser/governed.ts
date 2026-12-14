/**
 * The governed record of a saved portal draft (cell G4): verb
 * `portal.save_draft`, one idempotency key per approved work item, born
 * `approved` (the person's decision) before the runner runs, and stamped
 * `executed` with a receipt hash only when a save step succeeded. Pure.
 * No `any`, no em dashes.
 */

import {
  type BrowserTaskPayload,
  PORTAL_EXECUTION_RAIL,
  PORTAL_SAVE_DRAFT_VERB,
  type PortalRow,
  type SiteRow,
} from './types.ts';

/** The governed record of a draft save, born `approved` before the runner runs. */
export type GovernedDraftInsert = {
  nonprofit_id: string;
  principal_type: 'human_user';
  principal_id: string;
  action_verb: typeof PORTAL_SAVE_DRAFT_VERB;
  parameters: Record<string, unknown>;
  policy_evaluation: Record<string, unknown>;
  status: 'approved';
  approval_tier: 'single_human_amber';
  approved_by: string;
  approved_at: string;
  execution_rail: typeof PORTAL_EXECUTION_RAIL;
  idempotency_key: string;
  source_system: 'phil_work_items';
  source_record_id: string;
};

export const draftIdempotencyKey = (workItemId: string): string =>
  `${PORTAL_SAVE_DRAFT_VERB}:${workItemId}`;

export function buildGovernedDraft(input: {
  nonprofitId: string;
  workItemId: string;
  approvedBy: string;
  approvedAt: string;
  site: SiteRow;
  portal: PortalRow;
  task: BrowserTaskPayload;
  fieldKeys: string[];
}): GovernedDraftInsert {
  return {
    nonprofit_id: input.nonprofitId,
    principal_type: 'human_user',
    principal_id: input.approvedBy,
    action_verb: PORTAL_SAVE_DRAFT_VERB,
    parameters: {
      workItemId: input.workItemId,
      siteId: input.site.id,
      portalKey: input.portal.portal_key,
      startUrl: input.task.startUrl,
      fieldKeys: input.fieldKeys,
    },
    policy_evaluation: {
      source: 'phil_browser',
      checks: [
        'site_active',
        'terms_passed',
        'mode_within_ceilings',
        'url_on_portal',
        'named_approval',
      ],
      approverRole: input.portal.approver_role,
    },
    status: 'approved',
    approval_tier: 'single_human_amber',
    approved_by: input.approvedBy,
    approved_at: input.approvedAt,
    execution_rail: PORTAL_EXECUTION_RAIL,
    idempotency_key: draftIdempotencyKey(input.workItemId),
    source_system: 'phil_work_items',
    source_record_id: input.workItemId,
  };
}

/** The portable receipt hashed into `receipt_hash` when the draft is saved. */
export function draftReceipt(row: GovernedDraftInsert, sessionId: string, executedAt: string) {
  return {
    action_verb: row.action_verb,
    nonprofit_id: row.nonprofit_id,
    principal: { type: row.principal_type, id: row.principal_id },
    approval: {
      tier: row.approval_tier,
      approved_by: row.approved_by,
      approved_at: row.approved_at,
    },
    execution: {
      rail: row.execution_rail,
      remote_reference_id: sessionId,
      executed_at: executedAt,
    },
    idempotency_key: row.idempotency_key,
  };
}
