/**
 * Governed Finance Funds & Annual Budget handlers Phil stages and a person approves
 * (`GR-11`, `BD-06`).
 *
 *   grant_allocation_upsert   create, update, or approve a `grant_allocations` row
 *                             scoped to the caller's organization via `@api`
 *   budget_create_or_approve  delegated to `./financeLedgerBudgets`
 *
 * Every path is fail-closed: tenant ids are verified before writes, ceiling and
 * amount guards reject invalid inputs, and any `@api` error returns `{ success: false }`
 * without claiming persistence. Records only: nothing here moves cash.
 * No `any`, no em dashes.
 */

import { grantAllocationsApi, grantsApi, type GrantAllocation } from '../../grants';
import { programsApi } from '../../programs';
import type { AssistantActionHandler, AssistantActionResult } from '../../assistantActionsTypes';
import { handleBudgetCreateOrApprove } from './financeLedgerBudgets';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const AWARDED_STATUSES = new Set(['awarded', 'active']);

function fail(message: string): AssistantActionResult {
  return { success: false, data: null, message };
}

function cleanString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function errorReason(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg.trim();
  }
  return fallback;
}

function fmtDollars(value: number): string {
  return `$${Math.round(value).toLocaleString('en-US')}`;
}

async function handleGrantAllocationUpsert(
  payload: Record<string, unknown>,
  nonprofitId: string,
): Promise<AssistantActionResult> {
  const orgId = cleanString(nonprofitId);
  if (!orgId) return fail('An active organization is required.');

  const allocationId = cleanString(payload.allocation_id);
  const grantId = cleanString(payload.grant_id);
  const programId = cleanString(payload.program_id);
  const shouldApprove = payload.approve === true;
  const rawAmount =
    typeof payload.allocated_amount === 'string'
      ? Number(payload.allocated_amount)
      : payload.allocated_amount;
  const hasAmount = rawAmount !== undefined && rawAmount !== null;
  if (
    hasAmount &&
    (typeof rawAmount !== 'number' || !Number.isFinite(rawAmount) || rawAmount <= 0)
  ) {
    return fail('The allocated amount must be a positive dollar figure greater than zero.');
  }
  const amount = hasAmount ? Math.round((rawAmount as number) * 100) / 100 : null;

  const start = cleanString(payload.time_window_start);
  const end = cleanString(payload.time_window_end);
  if ((start && !ISO_DATE.test(start)) || (end && !ISO_DATE.test(end))) {
    return fail('Allocation window dates must be written as YYYY-MM-DD.');
  }
  if (start && end && end < start) {
    return fail('The allocation window ends before it starts.');
  }

  const [grantsRes, programsRes, allocRes] = await Promise.all([
    grantsApi.list(orgId),
    programsApi.list(orgId),
    grantAllocationsApi.listForNonprofit(orgId),
  ]);
  if (grantsRes.error) {
    return fail(`Could not verify awarded grants: ${errorReason(grantsRes.error, 'read failed')}.`);
  }
  if (programsRes.error) {
    return fail(`Could not verify programs: ${errorReason(programsRes.error, 'read failed')}.`);
  }
  if (allocRes.error) {
    return fail(`Could not read grant allocations: ${errorReason(allocRes.error, 'read failed')}.`);
  }

  const grantRows = Array.isArray(grantsRes.data)
    ? (grantsRes.data as Record<string, unknown>[])
    : [];
  const programRows = Array.isArray(programsRes.data?.programs)
    ? (programsRes.data.programs as Record<string, unknown>[])
    : [];
  const existingAllocs: GrantAllocation[] = Array.isArray(allocRes.data) ? allocRes.data : [];

  const targetExisting = allocationId
    ? (existingAllocs.find((a) => a.id === allocationId) ?? null)
    : grantId && programId
      ? (existingAllocs.find(
          (a) => a.grant_id === grantId && a.program_id === programId && a.status === 'proposed',
        ) ?? null)
      : null;

  if (allocationId && !targetExisting) {
    return fail('That grant allocation was not found in this workspace. Nothing changed.');
  }
  if (targetExisting?.status === 'retired') {
    return fail('That grant allocation is retired and cannot be modified.');
  }
  if (targetExisting?.status === 'approved') {
    return fail(
      'An approved grant allocation stays fixed on record; propose a new allocation instead.',
    );
  }

  const resolvedGrantId = grantId ?? targetExisting?.grant_id ?? null;
  const resolvedProgramId = programId ?? targetExisting?.program_id ?? null;
  if (!resolvedGrantId) return fail('Which awarded grant? A grant_id is required.');
  if (!resolvedProgramId) return fail('Which program? A program_id is required.');

  const grantRow = grantRows.find((g) => cleanString(g.id) === resolvedGrantId);
  if (!grantRow) return fail('That grant was not found in this workspace. Nothing changed.');
  const grantStatus = (cleanString(grantRow.status) ?? 'awarded').toLowerCase();
  if (!AWARDED_STATUSES.has(grantStatus)) {
    return fail(
      `Grant is "${grantStatus}", not awarded. Record the award before allocating funding.`,
    );
  }

  const programRow = programRows.find((p) => cleanString(p.id) === resolvedProgramId);
  if (!programRow) return fail('That program was not found in this workspace. Nothing changed.');

  const awardTotalRaw = Number(
    grantRow.amount_awarded ?? grantRow.awarded_amount ?? grantRow.amount_requested ?? 0,
  );
  const awardTotal = Number.isFinite(awardTotalRaw) && awardTotalRaw > 0 ? awardTotalRaw : null;
  const nextAmount = amount ?? targetExisting?.allocated_amount ?? null;
  if (nextAmount === null || nextAmount <= 0) {
    return fail('A positive allocated_amount is required.');
  }

  if (awardTotal !== null) {
    const otherTotal = existingAllocs
      .filter(
        (a) =>
          a.grant_id === resolvedGrantId && a.status !== 'retired' && a.id !== targetExisting?.id,
      )
      .reduce((sum, a) => sum + (Number(a.allocated_amount) || 0), 0);
    if (otherTotal + nextAmount > awardTotal) {
      const left = Math.max(0, awardTotal - otherTotal);
      return fail(
        `Allocation of ${fmtDollars(nextAmount)} exceeds the grant ceiling (${fmtDollars(left)} available of ${fmtDollars(awardTotal)}). Nothing changed.`,
      );
    }
  }

  let saved: GrantAllocation | null = targetExisting;
  if (targetExisting) {
    const upd = await grantAllocationsApi.update(targetExisting.id, {
      program_id: resolvedProgramId,
      allocated_amount: nextAmount,
      ...(payload.cost_category !== undefined
        ? { cost_category: cleanString(payload.cost_category) }
        : {}),
      ...(payload.restriction_basis !== undefined
        ? { restriction_basis: cleanString(payload.restriction_basis) }
        : {}),
      ...(start !== null ? { time_window_start: start } : {}),
      ...(end !== null ? { time_window_end: end } : {}),
    });
    if (upd.error || !upd.data) {
      return fail(
        `Could not update the grant allocation: ${errorReason(upd.error, 'save refused')}. Nothing changed.`,
      );
    }
    saved = upd.data;
  } else {
    const created = await grantAllocationsApi.propose(
      {
        nonprofit_id: orgId,
        grant_id: resolvedGrantId,
        program_id: resolvedProgramId,
        allocated_amount: nextAmount,
        cost_category: cleanString(payload.cost_category),
        restriction_basis: cleanString(payload.restriction_basis),
        time_window_start: start,
        time_window_end: end,
      },
      awardTotal,
    );
    if (created.error || !created.data) {
      return fail(
        `Could not record the grant allocation: ${errorReason(created.error, 'save refused')}. Nothing changed.`,
      );
    }
    saved = created.data;
  }

  if (shouldApprove && saved) {
    const approved = await grantAllocationsApi.approve(saved.id);
    if (approved.error || !approved.data) {
      return fail(
        `Allocation was saved as proposed, but approval failed: ${errorReason(approved.error, 'approval refused')}.`,
      );
    }
    saved = approved.data;
  }

  const grantLabel =
    cleanString(grantRow.grant_name) ??
    cleanString(grantRow.title) ??
    cleanString(grantRow.funder_name) ??
    'grant';
  const programLabel = cleanString(programRow.name) ?? 'program';
  const verb = shouldApprove ? 'Approved' : targetExisting ? 'Updated' : 'Proposed';
  return {
    success: true,
    data: saved,
    message: `${verb} **${fmtDollars(nextAmount)}** grant allocation from **${grantLabel}** to **${programLabel}**.`,
  };
}

export const financeLedgerAllocationHandlers: Record<string, AssistantActionHandler> = {
  grant_allocation_upsert: handleGrantAllocationUpsert,
  budget_create_or_approve: handleBudgetCreateOrApprove,
};
