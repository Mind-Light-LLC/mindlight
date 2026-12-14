/**
 * Typed RPC client for server-governed grant submission and award-to-books writes.
 * Zero `any`, no em dashes.
 */

import api from '@api/client';
import {
  isRecord,
  normalizeRpcError,
  parseAwardReceiptPayload,
  parseSubmitReceiptPayload,
  readNullableStr,
  type GrantLifecycleRpcResult,
  type RecordGrantAwardInput,
  type RecordGrantAwardReceipt,
  type SubmitGrantApplicationInput,
  type SubmitGrantApplicationReceipt,
} from './grantLifecycleRpc.types';

export * from './grantLifecycleRpc.types';

export async function submitGrantApplicationRpc(
  input: SubmitGrantApplicationInput,
): Promise<GrantLifecycleRpcResult<SubmitGrantApplicationReceipt>> {
  const nonprofitId = input.nonprofitId.trim();
  const applicationId = input.applicationId.trim();
  if (!nonprofitId || !applicationId) {
    return {
      data: null,
      error: { message: 'Organization and application identifiers are required.' },
    };
  }
  try {
    const response: unknown = await api.rpc('submit_grant_application', {
      p_nonprofit_id: nonprofitId,
      p_application_id: applicationId,
      p_method: input.method,
      p_package_hash: readNullableStr(input.packageHash),
      p_confirmation_number: readNullableStr(input.confirmationNumber),
      p_follow_up_due_date: readNullableStr(input.followUpDueDate),
    });
    if (!isRecord(response)) {
      return { data: null, error: { message: 'Submission receipt could not be verified.' } };
    }
    if (response.error) {
      return {
        data: null,
        error: normalizeRpcError(response.error, 'Could not submit grant application.'),
      };
    }
    const receipt = parseSubmitReceiptPayload(response.data);
    if (!receipt) {
      return {
        data: null,
        error: { message: 'Submission receipt returned an incomplete record.' },
      };
    }
    return { data: receipt, error: null };
  } catch (err: unknown) {
    return { data: null, error: normalizeRpcError(err, 'Could not submit grant application.') };
  }
}

export async function recordGrantAwardRpc(
  input: RecordGrantAwardInput,
): Promise<GrantLifecycleRpcResult<RecordGrantAwardReceipt>> {
  const nonprofitId = input.nonprofitId.trim();
  if (!nonprofitId) {
    return { data: null, error: { message: 'Organization identifier is required.' } };
  }
  if (!Number.isFinite(input.amountAwarded) || input.amountAwarded <= 0) {
    return { data: null, error: { message: 'Enter a positive award amount in USD.' } };
  }
  const awardPayload: Record<string, unknown> = {
    application_id: readNullableStr(input.applicationId),
    funder_name: readNullableStr(input.funderName),
    title: readNullableStr(input.title),
    grant_name: readNullableStr(input.grantName),
    amount_awarded: input.amountAwarded,
    restriction: input.restriction,
    award_date: readNullableStr(input.awardDate),
    project_period_start: readNullableStr(input.projectPeriodStart),
    project_period_end: readNullableStr(input.projectPeriodEnd),
    program_id: readNullableStr(input.programId),
    report_due_date: readNullableStr(input.reportDueDate),
  };
  if (Array.isArray(input.milestones) && input.milestones.length > 0) {
    awardPayload.milestones = input.milestones.map((ms) => ({
      title: ms.title.trim(),
      due_date: readNullableStr(ms.due_date),
      description: readNullableStr(ms.description),
    }));
  }
  try {
    const response: unknown = await api.rpc('record_grant_award', {
      p_nonprofit_id: nonprofitId,
      p_award: awardPayload,
    });
    if (!isRecord(response)) {
      return { data: null, error: { message: 'Award receipt could not be verified.' } };
    }
    if (response.error) {
      return {
        data: null,
        error: normalizeRpcError(response.error, 'Could not record grant award.'),
      };
    }
    const receipt = parseAwardReceiptPayload(response.data, nonprofitId);
    if (!receipt) {
      return {
        data: null,
        error: { message: 'Award receipt returned an incomplete ledger record.' },
      };
    }
    return { data: receipt, error: null };
  } catch (err: unknown) {
    return { data: null, error: normalizeRpcError(err, 'Could not record grant award.') };
  }
}

export const grantLifecycleRpcApi = {
  submitApplication: submitGrantApplicationRpc,
  recordAward: recordGrantAwardRpc,
};
