/**
 * Input and calculator contract types for Foundation Live Bilateral GMS (Wave 3 Cell B3.3).
 * Zero `any`, zero em dashes.
 */
import type {
  ClarificationThreadStatus,
  ClarificationTopicKind,
  FoundationAdvisedFund,
  FoundationAdvisedFundStatus,
  FoundationAdvisedFundType,
  FoundationGrantAward,
  FoundationGrantAwardStatus,
  FoundationGrantRestrictionType,
  FoundationGrantTranche,
  FoundationGrantTrancheStatus,
  FoundationReviewRecommendation,
  FoundationReviewStage,
  FoundationRfpSubmissionStatus,
  FoundationSiteVisitMode,
  FoundationSiteVisitStatus,
  FoundationTranchePaymentMethod,
} from './foundationGmsTypes';

export interface CreateFoundationRfpSubmissionInput {
  foundationPrincipalId: string;
  nonprofitId: string;
  rfpId?: string | null;
  submissionTitle: string;
  programArea?: string | null;
  requestedAmountCents?: number;
  status?: 'draft' | 'submitted';
  narrativePayload?: Record<string, unknown>;
  budgetPayload?: Record<string, unknown>;
  dataRoomSnapshotId?: string | null;
}

export interface UpdateFoundationRfpSubmissionInput {
  status?: FoundationRfpSubmissionStatus;
  decisionNotes?: string | null;
  decisionAt?: string | null;
  requestedAmountCents?: number;
  narrativePayload?: Record<string, unknown>;
  budgetPayload?: Record<string, unknown>;
}

export interface UpsertFoundationApplicationReviewInput {
  submissionId: string;
  foundationPrincipalId: string;
  nonprofitId: string;
  reviewStage?: FoundationReviewStage;
  recommendation?: FoundationReviewRecommendation;
  overallScore?: number | null;
  rubricScores?: Record<string, unknown>;
  conflictOfInterestDisclosed?: boolean;
  internalNotes?: string | null;
  completedAt?: string | null;
}

export interface CreateFoundationAdvisedFundInput {
  foundationPrincipalId: string;
  fundName: string;
  fundCode?: string | null;
  fundType?: FoundationAdvisedFundType;
  balanceCents?: number;
  availableToGrantCents?: number;
  spendingPolicyRate?: number | null;
  status?: FoundationAdvisedFundStatus;
  advisorPrincipalId?: string | null;
  designatedNonprofitId?: string | null;
  metadata?: Record<string, unknown>;
}

export interface CreateFoundationGrantAwardInput {
  foundationPrincipalId: string;
  nonprofitId: string;
  awardTitle: string;
  awardAmountCents: number;
  rfpId?: string | null;
  submissionId?: string | null;
  advisedFundId?: string | null;
  awardNumber?: string | null;
  restrictionType?: FoundationGrantRestrictionType;
  grantStartDate?: string | null;
  grantEndDate?: string | null;
  status?: FoundationGrantAwardStatus;
  reportingRequirements?: unknown[];
}

export interface UpdateFoundationGrantAwardInput {
  status?: FoundationGrantAwardStatus;
  disbursedCents?: number;
  agreementSignedAt?: string | null;
  reportingRequirements?: unknown[];
}

export interface CreateFoundationGrantTrancheInput {
  awardId: string;
  foundationPrincipalId: string;
  nonprofitId: string;
  trancheNumber: number;
  amountCents: number;
  scheduledDate: string;
  paymentMethod?: FoundationTranchePaymentMethod;
  status?: FoundationGrantTrancheStatus;
  releaseConditions?: unknown[];
}

export interface ReleaseFoundationGrantTrancheInput {
  trancheId: string;
  status: FoundationGrantTrancheStatus;
  paymentReference?: string | null;
  disbursedAt?: string | null;
  conditionsMetAt?: string | null;
}

export interface CreateFoundationSiteVisitInput {
  foundationPrincipalId: string;
  nonprofitId: string;
  visitTitle: string;
  scheduledStartAt: string;
  scheduledEndAt?: string | null;
  visitMode?: FoundationSiteVisitMode;
  locationLabel?: string | null;
  submissionId?: string | null;
  awardId?: string | null;
  agenda?: string | null;
  sharedSummary?: string | null;
}

export interface UpdateFoundationSiteVisitInput {
  status?: FoundationSiteVisitStatus;
  sharedSummary?: string | null;
  agenda?: string | null;
  locationLabel?: string | null;
  scheduledStartAt?: string;
  scheduledEndAt?: string | null;
}

export interface CreateClarificationThreadInput {
  counterpartyPrincipalId: string;
  nonprofitId: string;
  subject: string;
  topicKind?: ClarificationTopicKind;
  submissionId?: string | null;
  awardId?: string | null;
  siteVisitId?: string | null;
  initialMessageBody?: string;
  senderSide?: 'foundation' | 'nonprofit';
}

export interface AppendClarificationMessageInput {
  threadId: string;
  body: string;
  senderSide: 'foundation' | 'nonprofit';
  citationToken?: string | null;
  nextStatus?: ClarificationThreadStatus;
}

export interface QualifyingPayoutPaceInput {
  averageNetInvestmentAssetsCents: number;
  awards: readonly FoundationGrantAward[];
  tranches: readonly FoundationGrantTranche[];
  advisedFunds?: readonly FoundationAdvisedFund[];
  targetRatePct?: number;
}

export interface QualifyingPayoutPaceResult {
  measured: boolean;
  targetRatePct: number;
  requiredFloorCents: number;
  disbursedCents: number;
  scheduledCents: number;
  committedCents: number;
  qualifyingTotalCents: number;
  effectivePayoutRatePct: number | null;
  floorCoveragePct: number | null;
  surplusOrShortfallCents: number;
  status: 'ahead' | 'on_track' | 'behind' | 'unmeasured';
}

export interface BudgetLineItemInput {
  categoryLabel: string;
  approvedCents: number;
  actualOrProposedCents: number;
}

export interface BudgetLineVarianceItem {
  categoryLabel: string;
  approvedCents: number;
  actualOrProposedCents: number;
  deltaCents: number;
  variancePct: number;
  exceedsThreshold: boolean;
}

export interface BudgetLineVarianceResult {
  measured: boolean;
  thresholdPct: number;
  maxVariancePct: number | null;
  requiresFormalAmendment: boolean;
  flaggedCount: number;
  lines: readonly BudgetLineVarianceItem[];
}

export interface GranteeTaxProfile {
  nonprofitId: string;
  legalName: string;
  ein: string | null;
  foundationStatus?: string | null;
  cityState?: string | null;
}

export interface Form990PfPartXivRow {
  awardId: string;
  nonprofitId: string;
  recipientLegalName: string;
  recipientEin: string;
  foundationStatus: string;
  grantPurpose: string;
  paidAmountCents: number;
  awardNumber: string;
  taxYear: number | null;
}

export interface Form990PfPartXivSchedule {
  taxYear: number | null;
  rowCount: number;
  totalPaidCents: number;
  publicCharityCount: number;
  expenditureResponsibilityCount: number;
  rows: readonly Form990PfPartXivRow[];
}
