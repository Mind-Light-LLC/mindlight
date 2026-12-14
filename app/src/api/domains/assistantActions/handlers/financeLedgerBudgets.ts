/**
 * Governed Annual Budget handler (`budget_create_or_approve` for `BD-06`).
 * Runs client-side only after human approval; fail-closed via `@api`.
 * No `any`, no em dashes.
 */

import api from '@api/client';
import { financialsApi } from '../../financials';
import type { AssistantActionResult } from '../../assistantActionsTypes';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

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

function extractId(data: unknown): string | null {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== 'object') return null;
  return cleanString((row as { id?: unknown }).id);
}

async function archiveOtherActiveBudgets(orgId: string, keepId?: string): Promise<string | null> {
  const activeRes = await financialsApi.listBudgets({ nonprofit_id: orgId, status: 'active' });
  if (activeRes.error) {
    return errorReason(activeRes.error, 'could not check active budgets');
  }
  const rows = Array.isArray(activeRes.data) ? (activeRes.data as Record<string, unknown>[]) : [];
  for (const row of rows) {
    const rowId = cleanString(row.id);
    if (!rowId || rowId === keepId) continue;
    const arch = await api.updateWhere(
      'budgets',
      { id: rowId, nonprofit_id: orgId },
      { status: 'archived', updated_at: new Date().toISOString() },
    );
    if (arch.error) return errorReason(arch.error, 'could not archive prior active budget');
  }
  return null;
}

export async function handleBudgetCreateOrApprove(
  payload: Record<string, unknown>,
  nonprofitId: string,
): Promise<AssistantActionResult> {
  const orgId = cleanString(nonprofitId);
  if (!orgId) return fail('An active organization is required.');

  const action = cleanString(payload.action);
  if (action !== 'create_draft' && action !== 'create_and_approve' && action !== 'approve') {
    return fail('Specify action as create_draft, create_and_approve, or approve.');
  }

  if (action === 'approve') {
    const budgetId = cleanString(payload.budget_id);
    if (!budgetId) return fail('Which draft budget? A budget_id is required to approve.');
    const listRes = await financialsApi.listBudgets({ nonprofit_id: orgId });
    if (listRes.error) {
      return fail(`Could not read budgets: ${errorReason(listRes.error, 'read failed')}.`);
    }
    const budgets = Array.isArray(listRes.data) ? (listRes.data as Record<string, unknown>[]) : [];
    const target = budgets.find((b) => cleanString(b.id) === budgetId);
    if (!target) return fail('That budget was not found in this workspace. Nothing changed.');
    if (target.status === 'active') return fail('That budget is already active. Nothing changed.');
    if (target.status === 'archived') {
      return fail('An archived budget cannot be reactivated directly; create a new fiscal plan.');
    }

    const archErr = await archiveOtherActiveBudgets(orgId, budgetId);
    if (archErr) return fail(`Could not transition active budget: ${archErr}. Nothing changed.`);

    const upd = await api.updateWhere(
      'budgets',
      { id: budgetId, nonprofit_id: orgId },
      { status: 'active', updated_at: new Date().toISOString() },
    );
    if (upd.error) {
      return fail(
        `Could not approve the annual budget: ${errorReason(upd.error, 'save refused')}. Nothing changed.`,
      );
    }
    const name = cleanString(target.name) ?? 'Annual budget';
    const total = Number(target.total_amount) || 0;
    return {
      success: true,
      data: { ...target, status: 'active' },
      message: `Approved **${name}** (${fmtDollars(total)}) as the active annual budget.`,
    };
  }

  const rawYear =
    payload.fiscal_year !== undefined && payload.fiscal_year !== null
      ? Number(payload.fiscal_year)
      : new Date().getUTCFullYear();
  if (!Number.isInteger(rawYear) || rawYear < 2000 || rawYear > 2100) {
    return fail('The fiscal_year must be a four-digit integer between 2000 and 2100.');
  }
  const rawTotal =
    typeof payload.total_amount === 'string' ? Number(payload.total_amount) : payload.total_amount;
  if (typeof rawTotal !== 'number' || !Number.isFinite(rawTotal) || rawTotal <= 0) {
    return fail('A positive total_amount is required when creating an annual budget.');
  }
  const totalAmount = Math.round(rawTotal * 100) / 100;
  const periodStart = cleanString(payload.period_start) ?? `${rawYear}-01-01`;
  const periodEnd = cleanString(payload.period_end) ?? `${rawYear}-12-31`;
  if (!ISO_DATE.test(periodStart) || !ISO_DATE.test(periodEnd) || periodEnd < periodStart) {
    return fail(
      'Budget period dates must be valid YYYY-MM-DD strings with period_start <= period_end.',
    );
  }
  const name = cleanString(payload.name) ?? `FY${rawYear} Annual Operating Budget`;
  const targetStatus = action === 'create_and_approve' ? 'active' : 'draft';

  if (targetStatus === 'active') {
    const archErr = await archiveOtherActiveBudgets(orgId);
    if (archErr) return fail(`Could not transition active budget: ${archErr}. Nothing changed.`);
  }

  const created = await financialsApi.createBudget({
    nonprofit_id: orgId,
    name,
    fiscal_year: rawYear,
    period_start: periodStart,
    period_end: periodEnd,
    status: targetStatus,
    total_amount: totalAmount,
  });
  const createdId = extractId(created.data);
  if (created.error || !createdId) {
    return fail(
      `Could not save the annual budget: ${errorReason(created.error, 'save refused')}. Nothing changed.`,
    );
  }

  return {
    success: true,
    data: created.data,
    message:
      targetStatus === 'active'
        ? `Created and approved **${name}** (${fmtDollars(totalAmount)}) as the active annual budget.`
        : `Saved draft annual budget **${name}** (${fmtDollars(totalAmount)}) for board approval.`,
  };
}
