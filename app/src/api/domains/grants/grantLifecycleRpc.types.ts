/**
 * Types and tolerant response parsers for grant submission and award-to-books RPCs.
 * Zero `any`, no em dashes.
 */

import { readSubmission, type Submission, type SubmissionMethod } from './grantSubmissions.types';

export type GrantAwardRestriction =
  'unrestricted' | 'program_restricted' | 'time_restricted' | 'temporarily_restricted';

export interface GrantLifecycleRpcError {
  message: string;
}

export interface GrantLifecycleRpcResult<T> {
  data: T | null;
  error: GrantLifecycleRpcError | null;
}

export interface SubmitGrantApplicationInput {
  nonprofitId: string;
  applicationId: string;
  method: SubmissionMethod;
  packageHash?: string | null;
  confirmationNumber?: string | null;
  followUpDueDate?: string | null;
}

export interface GrantApplicationLifecycleSnapshot {
  id: string;
  nonprofit_id: string;
  status: string;
  funder_name: string | null;
  title: string | null;
  grant_name: string | null;
  submitted_date: string | null;
  decision_date: string | null;
  approved_by_user: string | null;
  approved_at: string | null;
  project_period_start: string | null;
  project_period_end: string | null;
  amount_requested: number | null;
  amount_awarded: number | null;
  restriction_type: string | null;
  fund_id: string | null;
}

export interface GrantLifecycleMilestoneSnapshot {
  id: string;
  application_id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  status: string;
}

export interface SubmitGrantApplicationReceipt {
  application: GrantApplicationLifecycleSnapshot;
  submission: Submission;
  milestone: GrantLifecycleMilestoneSnapshot | null;
}

export interface RecordGrantAwardMilestoneInput {
  title: string;
  due_date?: string | null;
  description?: string | null;
}

export interface RecordGrantAwardInput {
  nonprofitId: string;
  applicationId?: string | null;
  funderName?: string | null;
  title?: string | null;
  grantName?: string | null;
  amountAwarded: number;
  restriction: GrantAwardRestriction;
  awardDate?: string | null;
  projectPeriodStart?: string | null;
  projectPeriodEnd?: string | null;
  programId?: string | null;
  reportDueDate?: string | null;
  milestones?: ReadonlyArray<RecordGrantAwardMilestoneInput>;
}

export interface RecordedAwardFundSnapshot {
  id: string;
  nonprofit_id: string;
  name: string;
  type: string;
  balance: number;
  net_asset_class: string | null;
  restriction_type: string | null;
}

export interface RecordedAwardTransactionSnapshot {
  id: string;
  nonprofit_id: string;
  source: string;
  external_id: string | null;
  transaction_type: string;
  transaction_date: string;
  amount: number;
  currency: string | null;
  fund_type: string | null;
  category: string | null;
  grant_id: string | null;
  status: string;
}

export interface RecordGrantAwardReceipt {
  application: GrantApplicationLifecycleSnapshot;
  fund: RecordedAwardFundSnapshot;
  transaction: RecordedAwardTransactionSnapshot;
  milestones: GrantLifecycleMilestoneSnapshot[];
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readStr(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

export function readNullableStr(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

export function readNullableNum(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function normalizeRpcError(err: unknown, fallback: string): GrantLifecycleRpcError {
  if (isRecord(err) && typeof err.message === 'string' && err.message.trim().length > 0) {
    return { message: err.message.trim() };
  }
  if (err instanceof Error && err.message.trim().length > 0) {
    return { message: err.message.trim() };
  }
  return { message: fallback };
}

export function parseApplicationSnapshot(value: unknown): GrantApplicationLifecycleSnapshot | null {
  if (!isRecord(value)) return null;
  const id = readStr(value.id).trim();
  const nonprofitId = readStr(value.nonprofit_id).trim();
  if (!id || !nonprofitId) return null;
  return {
    id,
    nonprofit_id: nonprofitId,
    status: readStr(value.status, 'discovered'),
    funder_name: readNullableStr(value.funder_name),
    title: readNullableStr(value.title),
    grant_name: readNullableStr(value.grant_name),
    submitted_date: readNullableStr(value.submitted_date),
    decision_date: readNullableStr(value.decision_date),
    approved_by_user: readNullableStr(value.approved_by_user),
    approved_at: readNullableStr(value.approved_at),
    project_period_start: readNullableStr(value.project_period_start),
    project_period_end: readNullableStr(value.project_period_end),
    amount_requested: readNullableNum(value.amount_requested),
    amount_awarded: readNullableNum(value.amount_awarded),
    restriction_type: readNullableStr(value.restriction_type),
    fund_id: readNullableStr(value.fund_id),
  };
}

export function parseMilestoneSnapshot(value: unknown): GrantLifecycleMilestoneSnapshot | null {
  if (!isRecord(value)) return null;
  const id = readStr(value.id).trim();
  const applicationId = readStr(value.application_id).trim();
  const title = readStr(value.title).trim();
  if (!id || !applicationId || !title) return null;
  return {
    id,
    application_id: applicationId,
    title,
    description: readNullableStr(value.description),
    due_date: readNullableStr(value.due_date),
    status: readStr(value.status, 'pending'),
  };
}

export function parseSubmitReceiptPayload(payload: unknown): SubmitGrantApplicationReceipt | null {
  if (!isRecord(payload)) return null;
  const application = parseApplicationSnapshot(payload.application);
  const submission = readSubmission(payload.submission);
  const milestone =
    payload.milestone === null || payload.milestone === undefined
      ? null
      : parseMilestoneSnapshot(payload.milestone);
  if (!application || !submission) return null;
  return { application, submission, milestone };
}

export function parseAwardReceiptPayload(
  payload: unknown,
  nonprofitId: string,
): RecordGrantAwardReceipt | null {
  if (!isRecord(payload)) return null;
  const application = parseApplicationSnapshot(payload.application);
  const rawFund = isRecord(payload.fund) ? payload.fund : null;
  const rawTx = isRecord(payload.transaction) ? payload.transaction : null;
  const fundBalance = rawFund ? readNullableNum(rawFund.balance) : null;
  const txAmount = rawTx ? readNullableNum(rawTx.amount) : null;
  if (
    !application ||
    !rawFund ||
    !readStr(rawFund.id).trim() ||
    fundBalance === null ||
    !rawTx ||
    !readStr(rawTx.id).trim() ||
    txAmount === null
  ) {
    return null;
  }
  const milestones: GrantLifecycleMilestoneSnapshot[] = [];
  if (Array.isArray(payload.milestones)) {
    for (const item of payload.milestones) {
      const parsed = parseMilestoneSnapshot(item);
      if (parsed) milestones.push(parsed);
    }
  }
  return {
    application,
    fund: {
      id: readStr(rawFund.id).trim(),
      nonprofit_id: readStr(rawFund.nonprofit_id, nonprofitId),
      name: readStr(rawFund.name),
      type: readStr(rawFund.type, 'unrestricted'),
      balance: fundBalance,
      net_asset_class: readNullableStr(rawFund.net_asset_class),
      restriction_type: readNullableStr(rawFund.restriction_type),
    },
    transaction: {
      id: readStr(rawTx.id).trim(),
      nonprofit_id: readStr(rawTx.nonprofit_id, nonprofitId),
      source: readStr(rawTx.source, 'grant'),
      external_id: readNullableStr(rawTx.external_id),
      transaction_type: readStr(rawTx.transaction_type, 'income'),
      transaction_date: readStr(rawTx.transaction_date),
      amount: txAmount,
      currency: readNullableStr(rawTx.currency),
      fund_type: readNullableStr(rawTx.fund_type),
      category: readNullableStr(rawTx.category),
      grant_id: readNullableStr(rawTx.grant_id),
      status: readStr(rawTx.status, 'approved'),
    },
    milestones,
  };
}
