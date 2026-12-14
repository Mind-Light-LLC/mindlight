// Domain skills (read-only finance wave; injectable DB ports). The real ports live
// under phil/lib/ (like donorBriefPort.ts); deps.ts imports them from the lib.

// finance_health (read-only, deterministic; the server-side programCostSnapshot replica).
export { createFinanceHealthSkill } from '../skills/financeHealth.ts';
export {
  computeFinanceSnapshot,
  FINANCE_WINDOW_DAYS,
  matchesFinanceHealthIntent,
} from '../skills/financeHealth.io.ts';
export type {
  FinanceHealthResult,
  FinanceProgramBucket,
  FinanceSnapshot,
} from '../skills/financeHealth.io.ts';
export { FinanceHealthPortError, normalizeFinanceRow } from '../skills/financeHealth.port.ts';
export type {
  FinanceHealthPort,
  FinanceTxnRow,
  LoadExpenseTransactionsArgs,
} from '../skills/financeHealth.port.ts';

// program_health (read-only, deterministic; the DERIVED program pulse, never stored).
export { createProgramHealthSkill } from '../skills/programHealth.ts';
export {
  computeProgramPulse,
  matchesProgramHealthIntent,
  PROGRAM_FRESH_DAYS,
} from '../skills/programHealth.io.ts';
export type { ProgramPulse, ProgramPulseGap } from '../skills/programHealth.io.ts';
export { normalizeProgramRow, ProgramHealthPortError } from '../skills/programHealth.port.ts';
export type { ProgramHealthPort, ProgramHealthRow } from '../skills/programHealth.port.ts';

// program_intake (commits_on_approve; stages a program-create through the
// mirrored PROGRAM_DRAFT_CONTRACT; approval executes client-side).
export { createProgramIntakeSkill } from '../skills/programIntake.ts';
export { createSurfaceEditSkill } from '../skills/surfaceEdit.ts';
export { createArtifactComposeSkills } from '../skills/artifactCompose.ts';
export {
  createArtifactComposePort,
  ArtifactComposePortError,
  KIND_TABLES,
  type ArtifactComposePort,
} from '../skills/artifactCompose.port.ts';
export {
  matchesTemplateIntent,
  summarizeCoverage,
  type EvidenceCounts,
  type SectionCoverage,
  type TemplateCoverage,
} from '../skills/artifactCompose.io.ts';
export {
  TEMPLATE_SKILL_CONTRACTS,
  templateSkillContract,
} from '../templates/skillContracts.generated.ts';
export {
  extractProgramDraftCandidate,
  matchesProgramIntakeIntent,
} from '../skills/programIntake.io.ts';

// grant_spend (read-only, deterministic, cite-or-strip mandatory).
export { createGrantSpendSkill } from '../skills/grantSpend.ts';
export { matchesGrantSpendIntent, rollUpAllocations } from '../skills/grantSpend.io.ts';
export type {
  AllocationLine,
  GrantSpendResult,
  GrantSpendRollup,
} from '../skills/grantSpend.io.ts';
export {
  COMMITTED_ALLOCATION_STATUSES,
  GrantSpendPortError,
  isCommittedAllocation,
} from '../skills/grantSpend.port.ts';
export type {
  AllocationSpendRow,
  GrantSpendPort,
  LoadAllocationSpendArgs,
} from '../skills/grantSpend.port.ts';

// functional_expense (read-only, deterministic; TAGGED-rows-only 990 split).
export { createFunctionalExpenseSkill } from '../skills/functionalExpense.ts';
export {
  computeFunctionalSplit,
  COVERAGE_THRESHOLD,
  FUNCTION_TYPES,
  isFunctionType,
  matchesFunctionalExpenseIntent,
} from '../skills/functionalExpense.io.ts';
export type {
  FunctionalExpenseResult,
  FunctionalSplit,
  FunctionType,
} from '../skills/functionalExpense.io.ts';
export {
  FunctionalExpensePortError,
  normalizeFunctionalRow,
} from '../skills/functionalExpense.port.ts';
export type {
  FunctionalExpensePort,
  FunctionalTxnRow,
  LoadFunctionTypeRowsArgs,
} from '../skills/functionalExpense.port.ts';

// expense_categorize (WRITE; commits_on_approve; governed through the action path).
export {
  createExpenseCategorizeSkill,
  readConfirmedInput as readExpenseConfirmedInput,
} from '../skills/expenseCategorize.ts';
export {
  draftActionToExpensePayload,
  evaluateExpenseGate,
  expenseSourceAttribution,
  matchesExpenseCategorizeIntent,
  payloadToDraftAction as expensePayloadToDraftAction,
  proposalToDraftAction as expenseProposalToDraftAction,
  rowToProposal as expenseRowToProposal,
} from '../skills/expenseCategorize.io.ts';
export type {
  ExpenseCategorizeConfirmedInput,
  ExpenseCategorizeProposal,
  ExpenseCategorizeWritePayload,
  ExpenseCategorizeWriteResult,
  ExpenseGateDecision,
  ExpenseRow,
} from '../skills/expenseCategorize.io.ts';
export {
  ExpenseCategorizePortError,
  type ExpenseCategorizePort,
} from '../skills/expenseCategorize.port.ts';

// finance_coding_queue / payroll_split (Wave H read workplaces) + transaction_match write.
export { createFinanceCodingQueueSkill } from '../skills/financeCodingQueue.ts';
export {
  matchesFinanceCodingQueueIntent,
  buildCodingQueueSurface,
} from '../skills/financeCodingQueue.io.ts';
export {
  FinanceCodingQueuePortError,
  type FinanceCodingQueuePort,
  type CodingQueueTxnRow,
} from '../skills/financeCodingQueue.port.ts';

export { createPayrollSplitSkill } from '../skills/payrollSplit.ts';
export { matchesPayrollSplitIntent, buildPayrollSplitSurface } from '../skills/payrollSplit.io.ts';
export {
  PayrollSplitPortError,
  type PayrollSplitPort,
  type PayrollAllocationRow,
} from '../skills/payrollSplit.port.ts';

export {
  createTransactionMatchSkill,
  readConfirmedMatchInput,
} from '../skills/transactionMatch.ts';
export {
  draftActionToMatchPayload,
  evaluateMatchGate,
  isMatchKind,
  matchesTransactionMatchIntent,
  payloadToDraftAction as matchPayloadToDraftAction,
} from '../skills/transactionMatch.io.ts';
export type {
  MatchKind,
  TransactionMatchConfirmedInput,
  TransactionMatchTarget,
  TransactionMatchWritePayload,
} from '../skills/transactionMatch.io.ts';
export {
  TransactionMatchPortError,
  type TransactionMatchPort,
  type MatchGateRow,
  type TransactionMatchWriteResult,
} from '../skills/transactionMatch.port.ts';

export {
  FINANCE_ACCENT,
  FINANCE_SPENDING_SURFACES,
  buildFinanceSurfaceBlock,
  financeNavigateAction,
} from '../skills/financeWorkplace.io.ts';

// appeal_draft (read-only, strong tier, generative; cite-or-strip org claims).
export { buildAppealDraftCard, emitAppealDraftCards } from '../skills/appealDraft.card.ts';
export {
  createAppealDraftSkill,
  type CreateAppealDraftSkillOptions,
} from '../skills/appealDraft.ts';
export {
  applyCiteOrStrip,
  buildAppealPrompt,
  matchesAppealDraftIntent,
  parseAppealReply,
} from '../skills/appealDraft.io.ts';
export type { AppealDraftResult, AppealPrompt, AppealReply } from '../skills/appealDraft.io.ts';
export {
  AppealDraftPortError,
  type AppealDraftPort,
  type AppealGrounding,
  type AppealSource,
} from '../skills/appealDraft.port.ts';
