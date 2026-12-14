/**
 * Grant-domain @api sub-barrel.
 *
 * The grant-domain re-export blocks that used to live inline in `src/api/index.ts`
 * were extracted here (verbatim, no behavior change) to free room under the 400
 * effective-line modularity cap before the audit domain was added. `src/api/index.ts`
 * now re-exports this whole file with `export * from './domains/grants'`, so every
 * public `@api` import path is unchanged: `import { grantsApi } from '@api'` still
 * resolves exactly as before. The grant domain files themselves are unchanged in
 * place, except `grantsApi` which moved from `domains/grants.ts` to
 * `domains/grants/grantsApi.ts` so this directory sub-barrel could exist without a
 * file-versus-directory name collision (a `domains/grants.ts` file would shadow
 * this `domains/grants/index.ts` under bundler module resolution).
 */

// Core grants domain (moved into this directory; still re-exported at the same @api path).
export { grantsApi } from './grantsApi';

// Save a grant Phil found on the live web into the org's tracked grants, with the
// card's facts and source as provenance (the grant card's "Save opportunity").
export { saveDiscoveredGrantOpportunity } from './grantDiscoverySave';
export type { DiscoveredGrantCard, DiscoveredGrantSaveResult } from './grantDiscoverySave';

export { loadGrantReportSources, REPORT_MAX_PAGES } from './grantReportLoader';
export type {
  GrantReportDataset,
  GrantReportLoadResult,
  GrantReportReadReceipt,
  GrantReportReadStatus,
} from './grantReportLoader';
export type {
  GrantReportReads,
  GrantReportPage,
  GrantReportResult,
  ReportReadError,
  GrantReportGrant,
  GrantReportAllocation,
  GrantReportTransaction,
  GrantReportProgram,
  GrantReportOutcome,
} from './grantReportReads';

// Grant allocations: the grant -> program funding link. The table has been live
// and readable (Phil's grant_spend cites it) since the finance spine, with no way
// to create a row. This is that write path.
export {
  grantAllocationsApi,
  listAllocationsForGrant,
  listAllocationsForNonprofit,
  listAllocationsForProgram,
  proposeAllocation,
  approveAllocation,
  retireAllocation,
  updateAllocation,
  removeAllocation,
} from './grantAllocations';
export {
  ALLOCATION_STATUSES,
  isAllocationStatus,
  validateProposedAllocation,
  checkOverAllocation,
  summarizeAllocations,
  type GrantAllocation,
  type AllocationStatus,
  type AllocationTotals,
  type ProposeAllocationInput,
  type UpdateAllocationPatch,
} from './grantAllocations.types';

// Wave 4: grant answer capture + Past Answers library flywheel.
export { grantKbApi } from '../grant-kb';
export { grantResumesApi, listGrantResumes, RESUME_SOURCE_SYSTEM } from '../grantResumes';
export type { ResumeFileRow } from '../grantResumes';
export type { CaptureApprovedSectionParams, AnswerSupersedeKind } from '../grant-kb';

export {
  grantMilestonesApi,
  listMilestonesForApplication,
  listMilestonesForNonprofit,
  createMilestone,
  updateMilestone,
  removeMilestone,
  type GrantApplicationMilestone,
  type GrantMilestoneStatus,
  type CreateGrantMilestoneInput,
  type UpdateGrantMilestonePatch,
} from '../grantMilestones';

export {
  grantRequirementsApi,
  listRequirementsForApplication,
  bulkInsertRequirements,
  deleteRequirementsForApplication,
  type GrantRequirementsResult,
  type GrantRequirementsWriteResult,
} from '../grantRequirements';
export {
  readExtractedRequirement,
  readExtractedRequirements,
  type ExtractedRequirement,
  type ExtractedRequirementInsert,
  type RequirementKind,
  type RequirementCitation,
} from '../grantRequirements.types';

export { grantEligibilityDecisionsApi } from '../grantEligibilityDecisions';
export {
  readEligibilityDecision,
  readEligibilityDecisions,
  type EligibilityDecision,
  type EligibilityDecisionInsert,
  type DecisionStatus,
  type DecisionMethod,
  type DecisionCitation,
} from '../grantEligibilityDecisions.types';

export { grantApprovalsApi } from '../grantApprovals';
export { readApprovalEvent, readApprovalEvents } from '../grantApprovals.types';
export type {
  ApprovalEvent,
  ApprovalEventInsert,
  ReviewerRole,
  ApprovalDecision,
} from '../grantApprovals.types';

export {
  grantDataTablesApi,
  getGrantDataTable,
  upsertGrantDataTable,
  type GrantDataTableRow,
  type UpsertGrantDataTableInput,
  type GrantDataTableResult,
} from '../grantDataTables';

// Wave F: append-only per-application audit trail.
export { grantAuditEventsApi } from '../grantAuditEvents';
export { readAuditEvent, readAuditEvents } from '../grantAuditEvents.types';
export type { AuditEvent, AuditEventInsert, AuditEventType } from '../grantAuditEvents.types';

// Wave G: full-CRUD per-application submission record (close the audited loop).
export { grantSubmissions as grantSubmissionsApi } from './grantSubmissions';
export { readSubmission, readSubmissions } from './grantSubmissions.types';
export type { Submission, SubmissionInsert, SubmissionMethod } from './grantSubmissions.types';

// Wave E2: append-only locked, versioned package snapshot (the defensible record).
export { grantPackageVersionsApi } from './grantPackageVersions';
export type { LockVersionInput } from './grantPackageVersions';
export { readPackageVersion, readPackageVersions } from './grantPackageVersions.types';
export type { PackageVersion, PackageVersionInsert } from './grantPackageVersions.types';

export { grantDiscoveryDismissalsApi } from '../grantDiscoveryDismissals';
export type {
  DiscoveryDismissal,
  DiscoveryDismissalInput,
  DiscoveryDismissalsResult,
  DiscoveryDismissalWriteResult,
} from '../grantDiscoveryDismissals';

// Server-governed grant submission and award-to-books RPCs.
export {
  grantLifecycleRpcApi,
  submitGrantApplicationRpc,
  recordGrantAwardRpc,
  type GrantAwardRestriction,
  type GrantLifecycleRpcError,
  type GrantLifecycleRpcResult,
  type SubmitGrantApplicationInput,
  type GrantApplicationLifecycleSnapshot,
  type GrantLifecycleMilestoneSnapshot,
  type SubmitGrantApplicationReceipt,
  type RecordGrantAwardMilestoneInput,
  type RecordGrantAwardInput,
  type RecordedAwardFundSnapshot,
  type RecordedAwardTransactionSnapshot,
  type RecordGrantAwardReceipt,
} from './grantLifecycleRpc';
