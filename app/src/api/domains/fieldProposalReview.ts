import api from '@api/client';
import type { ApiResponse } from '../apiClientTypes';

/**
 * Client callers for the `field-proposal-review` Edge function, the ONLY door
 * through which a field or photo proposal is staged from Web/Case Sheet or
 * decided into canonical records.
 *
 * `@api` contract: invoke never throws; callers destructure `error`.
 */

const REVIEW_FUNCTION = 'field-proposal-review';

export type FieldProposalStatus = 'pending' | 'accepted' | 'rejected' | 'superseded';
export type FieldProposalConfidence = 'unreviewed' | 'low' | 'medium' | 'high';

export type ProposalObservationMode =
  'outcome_text' | 'inventory_count' | 'program_metric' | 'individual_observation';

export interface CountedPhotoItem {
  label: string;
  count: number;
  unit: string;
}

export interface ProposedOutcome {
  summary: string;
  suggestedValue: number | null;
  suggestedUnit: string | null;
  metricName: null;
  occurredAt: string;
  observationMode?: ProposalObservationMode;
  observedWhat?: string | null;
  countedItems?: CountedPhotoItem[];
  extractedFields?: Record<string, string | number | boolean>;
  direction?: 'inbound' | 'outbound';
  personId?: string | null;
  enrollmentId?: string | null;
  personDisplayName?: string | null;
  personRestricted?: boolean;
  qualitativeObservation?: string | null;
  visionModel?: string | null;
  visionConfidence?: number | null;
}

export interface FieldProposalEvidence {
  body: string;
  mediaUrl: string | null;
  storagePath?: string | null;
  phone: string | null;
  workerName: string | null;
  channel: string;
  derivation: string;
}

export interface FieldProposal {
  id: string;
  nonprofit_id: string;
  program_id: string | null;
  channel_id: string | null;
  message_id: string | null;
  kind: 'outcome_report';
  proposed: ProposedOutcome;
  evidence: FieldProposalEvidence;
  confidence: FieldProposalConfidence;
  status: FieldProposalStatus;
  created_at: string;
}

export interface AcceptFieldProposalParams {
  nonprofitId: string;
  proposalId: string;
  metricName: string;
  metricAchieved?: number;
  metricUnit?: string;
  note?: string;
  qualitativeNote?: string;
  direction?: 'inbound' | 'outbound';
}

export interface RejectFieldProposalParams {
  nonprofitId: string;
  proposalId: string;
  note?: string;
}

export interface StagePhotoProposalParams {
  nonprofitId: string;
  storagePath: string;
  mediaType: string;
  programId?: string | null;
  personId?: string | null;
  enrollmentId?: string | null;
  caption?: string;
  modeHint?: 'inventory_movement' | 'program_metric' | 'individual_observation';
}

export interface StagePhotoExtraction {
  mode: string;
  observedWhat: string;
  totalCount: number | null;
  unit: string | null;
  countedItems: CountedPhotoItem[];
  extractedFields: Record<string, string | number | boolean>;
  qualitativeObservation: string | null;
  confidence: number;
  summary: string;
}

export const fieldProposalReviewApi = {
  listPending: (nonprofitId: string): Promise<ApiResponse> =>
    api.invoke(REVIEW_FUNCTION, { action: 'list_pending', nonprofitId }),

  accept: (params: AcceptFieldProposalParams): Promise<ApiResponse> =>
    api.invoke(REVIEW_FUNCTION, { action: 'accept', ...params }),

  reject: (params: RejectFieldProposalParams): Promise<ApiResponse> =>
    api.invoke(REVIEW_FUNCTION, { action: 'reject', ...params }),

  stagePhoto: (params: StagePhotoProposalParams): Promise<ApiResponse> =>
    api.invoke(REVIEW_FUNCTION, { action: 'stage_photo', ...params }),
};
