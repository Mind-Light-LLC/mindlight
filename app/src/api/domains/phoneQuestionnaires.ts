/**
 * `@api` domain client for governed 1-by-1 text and voice-leapfrog phone questionnaires.
 * Invokes the `phil` Edge function (`phone-questionnaire-status`, `phone-questionnaire-stage`,
 * `phone-questionnaire-approve`) so authority and cohort suppression are always enforced server-side.
 */

import api from '@api/client';
import type { ApiResponse } from '../apiClientTypes';

const PHIL_FUNCTION = 'phil';

export type PhoneQuestionnaireAudience = 'volunteers' | 'participants' | 'all';

export interface PhoneQuestionnaireSummary {
  id: string;
  title: string;
  questionCount: number;
  isActive: boolean;
  responseCount: number;
}

export interface PhoneQuestionnaireWorkItem {
  id: string;
  title: string;
  status: string;
  draft_action?: {
    formId?: string;
    formTitle?: string;
    audience?: PhoneQuestionnaireAudience;
    questionCount?: number;
    questionLabels?: string[];
    recipientCount?: number;
    skippedSuppressed?: number;
  } | null;
  resolution_note?: string | null;
  created_at: string;
  approved_at?: string | null;
  executed_at?: string | null;
}

export interface PhoneQuestionnaireStatusResponse {
  ok: boolean;
  canApprove: boolean;
  audience: PhoneQuestionnaireAudience;
  addressableCount: number;
  skippedSuppressed: number;
  forms: PhoneQuestionnaireSummary[];
  workItems: PhoneQuestionnaireWorkItem[];
}

export interface StagePhoneQuestionnaireParams {
  nonprofitId: string;
  audience?: PhoneQuestionnaireAudience;
  formId?: string;
  prompt?: string;
  descriptor?: Record<string, unknown>;
}

export interface StagePhoneQuestionnaireResponse {
  ok: boolean;
  status: number;
  workItemId?: string;
  formId?: string;
  formTitle?: string;
  recipientCount?: number;
  skippedSuppressed?: number;
  error?: string;
}

export interface ApprovePhoneQuestionnaireResponse {
  ok: boolean;
  status: number;
  workItemId?: string;
  sentImessage?: number;
  sentSms?: number;
  skippedSuppressed?: number;
  failed?: number;
  error?: string;
}

export const phoneQuestionnairesApi = {
  getStatus: (
    nonprofitId: string,
    audience: PhoneQuestionnaireAudience = 'volunteers',
  ): Promise<ApiResponse<PhoneQuestionnaireStatusResponse>> =>
    api.invoke(PHIL_FUNCTION, {
      action: 'phone-questionnaire-status',
      nonprofitId,
      audience,
    }) as Promise<ApiResponse<PhoneQuestionnaireStatusResponse>>,

  stageDispatch: (
    params: StagePhoneQuestionnaireParams,
  ): Promise<ApiResponse<StagePhoneQuestionnaireResponse>> =>
    api.invoke(PHIL_FUNCTION, {
      action: 'phone-questionnaire-stage',
      ...params,
    }) as Promise<ApiResponse<StagePhoneQuestionnaireResponse>>,

  approveAndSend: (params: {
    nonprofitId: string;
    workItemId: string;
  }): Promise<ApiResponse<ApprovePhoneQuestionnaireResponse>> =>
    api.invoke(PHIL_FUNCTION, {
      action: 'phone-questionnaire-approve',
      ...params,
    }) as Promise<ApiResponse<ApprovePhoneQuestionnaireResponse>>,
};
