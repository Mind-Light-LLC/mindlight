/**
 * GrantApplication entity — applications submitted against discovered
 * grant opportunities.
 *
 * CRITICAL: This is a DISTINCT table from nonprofit_grants.
 * - nonprofit_grants → WorkspaceGrant (the org's internal pipeline tracker)
 * - nonprofit_grant_applications → GrantApplication (formal applications against
 *   discovered opportunities, with question_answers and document_checklist)
 *
 * Both must be modeled separately. See baseline.sql for schema.
 */

import type { BaseEntity, EntityId, ISODateTime } from './types.ts';

export type GrantApplicationStatus =
  | 'draft'
  | 'in_progress'
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'withdrawn'
  | string;

/**
 * A single question/answer pair within a grant application.
 */
export type ApplicationQuestion = {
  questionId: string;
  question: string;
  answer: string | null;
  wordLimit?: number;
};

/**
 * A document requirement within a grant application.
 */
export type DocumentChecklistItem = {
  documentId: string;
  name: string;
  required: boolean;
  uploaded: boolean;
  fileUrl: string | null;
};

/**
 * GrantApplication — a formal application submitted against a GrantOpportunity.
 * Stored in `nonprofit_grant_applications`.
 */
export type GrantApplication = BaseEntity & {
  nonprofitId: EntityId;
  /** Link to the external opportunity this application is for. */
  grantOpportunityId: EntityId;
  /** Link to the workspace grant tracker entry (if any). */
  workspaceGrantId: EntityId | null;
  /** Link to the program this application supports. */
  programId: EntityId | null;
  status: GrantApplicationStatus;
  /** Structured question/answer pairs. */
  questionAnswers: ApplicationQuestion[];
  /** Document checklist with upload status. */
  documentChecklist: DocumentChecklistItem[];
  /** When the application was submitted (null if still in progress). */
  submittedAt: ISODateTime | null;
  /** Internal notes. */
  notes: string | null;
};

/** Summary projection for listings. */
export type GrantApplicationSummary = Pick<
  GrantApplication,
  'id' | 'grantOpportunityId' | 'status' | 'submittedAt'
>;
