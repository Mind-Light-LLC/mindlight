/** Public approval APIs for outbound messages, inbound proposals and finance decisions. */

// Outbound: what the org is about to say. The queue and its rows.
export { outboundMessagesApi } from '../outboundMessages';
export type {
  OutboundMessageKind,
  OutboundMessageRow,
  OutboundMessageStatus,
} from '../outboundMessages';

// Outbound: the only door those rows move through.
export { outboundApprovalApi } from '../outboundApproval';
export type { PendingConfirmation, PendingThanks } from '../outboundApproval';

// Inbound: what the field reported back, and the door that admits it.
export { fieldProposalReviewApi } from '../fieldProposalReview';
export type {
  AcceptFieldProposalParams,
  CountedPhotoItem,
  FieldProposal,
  FieldProposalConfidence,
  FieldProposalEvidence,
  FieldProposalStatus,
  ProposalObservationMode,
  ProposedOutcome,
  RejectFieldProposalParams,
  StagePhotoExtraction,
  StagePhotoProposalParams,
} from '../fieldProposalReview';

export { financeApprovalApi } from './financeApprovalApi';
export { recordFinanceDecision, statusAfterDecision } from './financeApprovalDecision';
export type {
  FinanceApprovalContent,
  FinanceApprovalDecision,
  FinanceApprovalEntityType,
  FinanceApprovalPolicy,
  FinanceApprovalState,
  FinanceApprovalSubject,
  RecordFinanceApprovalParams,
  SetFinanceApprovalPolicyParams,
} from './financeApprovalTypes';
