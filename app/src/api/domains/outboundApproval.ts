import api from '@api/client';
import type { ApiResponse } from '../apiClientTypes';
import type { OutboundMessageKind } from './outboundMessages';

/**
 * Client callers for the outbound-approval Edge function, the ONLY door
 * through which an outbound message moves (stage, approve with optional human
 * edits then send, cancel). The browser holds no write grant on
 * public.outbound_messages, so there is no table write here and never will be:
 * every method is an invoke, the function re-derives authority from the JWT,
 * and approved_by is stamped server-side.
 *
 * `@api` contract: invoke never throws; callers destructure `error`.
 */

const OUTBOUND_FUNCTION = 'outbound-approval';

export interface StageOutboundParams {
  nonprofitId: string;
  kind: OutboundMessageKind;
  subject: string;
  body: string;
  donationId?: string;
  crmContactId?: string;
  profileId?: string;
  signupId?: string;
  provenance?: Record<string, unknown>;
}

export interface ApproveAndSendParams {
  nonprofitId: string;
  messageId: string;
  /** Optional human edits applied at approval; omitted fields keep the draft. */
  subject?: string;
  body?: string;
}

export interface CancelOutboundParams {
  nonprofitId: string;
  messageId: string;
}

/** A gift with no thank-you yet, as the Edge function reports it. */
export interface PendingThanks {
  donationId: string;
  donorName: string | null;
  amount: number | null;
  currency: string;
  giftDate: string | null;
}

/** A signup with no confirmation yet. */
export interface PendingConfirmation {
  signupId: string;
  volunteerName: string | null;
  opportunityTitle: string;
  startDate: string | null;
}

export const outboundApprovalApi = {
  stage: (params: StageOutboundParams): Promise<ApiResponse> =>
    api.invoke(OUTBOUND_FUNCTION, { action: 'stage', ...params }),

  /**
   * Gifts and signups still owed a note. Server-side and org-scoped: the
   * browser never queries donations for this, so the same membership check
   * that guards sending guards the list.
   */
  listPendingWork: (nonprofitId: string): Promise<ApiResponse> =>
    api.invoke(OUTBOUND_FUNCTION, { action: 'list_pending_work', nonprofitId }),

  /** Compose a grounded thank-you for one gift and stage it for approval. */
  stageThankYou: (params: { nonprofitId: string; donationId: string }): Promise<ApiResponse> =>
    api.invoke(OUTBOUND_FUNCTION, { action: 'stage_thank_you', ...params }),

  /** Compose a confirmation for one volunteer signup and stage it. */
  stageVolunteerConfirmation: (params: {
    nonprofitId: string;
    signupId: string;
  }): Promise<ApiResponse> =>
    api.invoke(OUTBOUND_FUNCTION, { action: 'stage_volunteer_confirmation', ...params }),

  approveAndSend: (params: ApproveAndSendParams): Promise<ApiResponse> =>
    api.invoke(OUTBOUND_FUNCTION, { action: 'approve_and_send', ...params }),

  cancel: (params: CancelOutboundParams): Promise<ApiResponse> =>
    api.invoke(OUTBOUND_FUNCTION, { action: 'cancel', ...params }),
};
