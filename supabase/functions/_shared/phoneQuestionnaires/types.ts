/**
 * Shared types for the 1-by-1 text and voice-leapfrog phone questionnaire engine (Edge / Deno).
 * Strict TypeScript. Zero `any`. Zero cross-runtime imports. Zero em dashes.
 */

export const QUESTIONNAIRE_LOCALES = ['en', 'es', 'zh', 'tl', 'vi', 'ko', 'ar'] as const;
export type QuestionnaireLocale = (typeof QUESTIONNAIRE_LOCALES)[number];

export type QuestionnaireFieldType =
  | 'short_text'
  | 'long_text'
  | 'number'
  | 'date'
  | 'single_select'
  | 'yes_no'
  | 'email'
  | 'phone'
  | 'photo';

export interface QuestionnaireOption {
  readonly value: string;
  readonly label: string;
}

export interface QuestionnaireField {
  readonly id: string;
  readonly label: string;
  readonly type: QuestionnaireFieldType;
  readonly required: boolean;
  readonly helpText?: string;
  readonly options?: readonly QuestionnaireOption[];
  /** Canonical profile key when different from `id` (e.g. `t_shirt_size`, `dietary_restrictions`). */
  readonly profileKey?: string;
}

export interface QuestionnaireDescriptorV1 {
  readonly version: 1;
  readonly title: string;
  readonly description?: string;
  readonly confirmationMessage?: string;
  readonly fields: readonly QuestionnaireField[];
}

export type PhoneQuestionnaireTransport = 'imessage' | 'sms' | 'whatsapp';

export type PhoneQuestionnaireStatus =
  'collecting' | 'awaiting_confirm' | 'completed' | 'cancelled';

export interface PhoneQuestionnaireSessionV1 {
  readonly kind: 'phone_questionnaire_session_v1';
  readonly sessionId: string;
  readonly nonprofitId: string;
  readonly nonprofitName: string;
  readonly formId: string;
  readonly programId: string | null;
  readonly shortCode: string;
  readonly transport: PhoneQuestionnaireTransport;
  readonly phone: string;
  readonly locale: QuestionnaireLocale;
  readonly status: PhoneQuestionnaireStatus;
  readonly descriptor: QuestionnaireDescriptorV1;
  readonly currentFieldIndex: number;
  readonly draftAnswers: Readonly<Record<string, string | number | boolean>>;
  readonly personId: string | null;
  readonly volunteerId: string | null;
  readonly respondentName: string | null;
  readonly respondentEmail: string | null;
  readonly householdMemberIndex: number;
  readonly householdRespondentLabel: string | null;
  readonly lastResponseId: string | null;
  readonly startedAt: string;
  readonly updatedAt: string;
  readonly expiresAt: string;
}

export interface QuestionnairePersistPayload {
  readonly nonprofitId: string;
  readonly formId: string;
  readonly programId: string | null;
  readonly phone: string;
  readonly locale: QuestionnaireLocale;
  readonly transport: PhoneQuestionnaireTransport;
  readonly personId: string | null;
  readonly volunteerId: string | null;
  readonly respondentName: string | null;
  readonly respondentEmail: string | null;
  readonly householdMemberIndex: number;
  readonly householdRespondentLabel: string | null;
  readonly answers: Readonly<Record<string, string | number | boolean>>;
  readonly fields: readonly QuestionnaireField[];
}

export interface QuestionnaireStepOutcome {
  readonly handled: boolean;
  readonly nextSession: PhoneQuestionnaireSessionV1;
  readonly replyParts: string[];
  readonly persistPayload: QuestionnairePersistPayload | null;
  readonly suggestedTapback?: string | null;
}
