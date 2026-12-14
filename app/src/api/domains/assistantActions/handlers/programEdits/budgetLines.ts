/**
 * Program budget lines Phil stages and a person approves:
 *
 *   program_budget_line_add     plan an amount for one program on the org's
 *                               ONE active budget (one line per program, the
 *                               same model the Finance program budgets use)
 *   program_budget_line_update  change the planned amount of one existing line
 *                               (from -> to card)
 *
 * Only the planned amount, because that is all Finance edits by hand; a line's
 * category and notes have no hand-edit form, so they are UI gaps, not tools.
 * Removing a line is not offered: `budget_line_items` has no archive or status
 * column (verified live 2026-11-25), and hard deletes are out of scope.
 *
 * Every read and write carries `nonprofit_id`, and RLS on both tables is
 * tenant membership (`_internal.is_member_of_tenant`). No `any`, no em dashes.
 */

import api from '@api/client';
import type {
  AssistantActionHandler,
  AssistantActionPayload,
} from '../../../assistantActionsTypes';
import {
  APPROVAL_REQUIRED,
  errorText,
  fail,
  isApproved,
  money,
  sameValue,
  staleRefusal,
  text,
} from './shared';

/** Each editable arg key and its `budget_line_items` column (verified live 2026-11-25). */
export const BUDGET_LINE_COLUMNS: Readonly<Record<string, string>> = {
  planned_amount: 'planned_amount',
};

type Row = Record<string, unknown>;

/** The PostgREST builder calls this file makes, typed so no `any` is needed. */
interface Filterable {
  select: (columns: string) => Filterable;
  eq: (column: string, value: string) => Filterable;
  limit: (count: number) => Filterable;
}

async function rows(table: string, build: (q: Filterable) => Filterable): Promise<Row[] | null> {
  const result = await api.query(table, (q: Filterable) => build(q));
  if (result.error) return null;
  return Array.isArray(result.data) ? (result.data as Row[]) : [];
}

/** The planned amount this edit sets. A string is a refusal. */
export function plannedAmount(payload: AssistantActionPayload): number | string {
  if (payload.planned_amount === undefined || payload.planned_amount === null) {
    return 'How much? A planned amount is required.';
  }
  const amount = money(payload.planned_amount, 'planned amount');
  return typeof amount === 'number' ? amount : amount.refusal;
}

async function activeBudgetId(nonprofitId: string): Promise<string | { message: string }> {
  const budgets = await rows('budgets', (q) =>
    q.select('id').eq('nonprofit_id', nonprofitId).eq('status', 'active').limit(2),
  );
  if (!budgets) return { message: 'The budget could not be read. Nothing changed.' };
  if (budgets.length === 0) {
    return {
      message:
        'There is no active budget yet. Start one in Finance, then ask again. Nothing changed.',
    };
  }
  if (budgets.length > 1) {
    return {
      message: 'More than one budget is active, so Phil cannot tell which to use. Nothing changed.',
    };
  }
  return String(budgets[0].id);
}

export const addBudgetLine: AssistantActionHandler = async (payload, nonprofitId) => {
  if (!isApproved(payload)) return fail(APPROVAL_REQUIRED);
  const programId = text(payload, 'program_id');
  if (!programId) return fail('Which program? A program id is required.');
  const amount = plannedAmount(payload);
  if (typeof amount === 'string') return fail(amount);

  const programs = await rows('nonprofit_programs', (q) =>
    q.select('id, name').eq('id', programId).eq('nonprofit_id', nonprofitId).limit(1),
  );
  if (!programs || programs.length !== 1) {
    return fail('That program was not found in this workspace. Nothing changed.');
  }
  const budgetId = await activeBudgetId(nonprofitId);
  if (typeof budgetId !== 'string') return fail(budgetId.message);
  const existing = await rows('budget_line_items', (q) =>
    q
      .select('id')
      .eq('budget_id', budgetId)
      .eq('program_id', programId)
      .eq('nonprofit_id', nonprofitId)
      .limit(1),
  );
  if (!existing) return fail('The budget lines could not be read. Nothing changed.');
  if (existing.length > 0) {
    return fail(
      'This program already has a line on the active budget. Ask Phil to edit that line instead.',
    );
  }

  const created = await api.create('budget_line_items', {
    nonprofit_id: nonprofitId,
    budget_id: budgetId,
    program_id: programId,
    planned_amount: amount,
  });
  if (created.error) {
    const reason = errorText(created.error, 'the save was refused');
    return fail(`Could not add the budget line: ${reason}. Nothing changed.`);
  }
  const name = String(programs[0].name ?? 'the program');
  const dollars = amount.toLocaleString('en-US');
  return {
    success: true,
    data: created.data,
    message: `Planned **$${dollars}** for **${name}** on the active budget.`,
  };
};

const LINE_SELECT = ['id', 'program_id', ...Object.values(BUDGET_LINE_COLUMNS)].join(', ');

async function readLine(id: string, nonprofitId: string): Promise<Row | null> {
  const found = await rows('budget_line_items', (q) =>
    q.select(LINE_SELECT).eq('id', id).eq('nonprofit_id', nonprofitId).limit(1),
  );
  return found && found.length === 1 ? found[0] : null;
}

export const updateBudgetLine: AssistantActionHandler = async (payload, nonprofitId) => {
  if (!isApproved(payload)) return fail(APPROVAL_REQUIRED);
  const lineId = text(payload, 'line_item_id');
  if (!lineId) return fail('Which budget line? A line item id is required.');
  const amount = plannedAmount(payload);
  if (typeof amount === 'string') return fail(amount);
  const patch = { planned_amount: amount };

  const row = await readLine(lineId, nonprofitId);
  if (!row) return fail('That budget line was not found in this workspace. Nothing changed.');
  const stale = staleRefusal(payload, row, BUDGET_LINE_COLUMNS);
  if (stale) return fail(stale);

  const write = await api.updateWhere(
    'budget_line_items',
    { id: lineId, nonprofit_id: nonprofitId },
    { ...patch, updated_at: new Date().toISOString() },
  );
  if (write.error) {
    const reason = errorText(write.error, 'the save was refused');
    return fail(`Could not update the budget line: ${reason}. Nothing changed.`);
  }
  const after = await readLine(lineId, nonprofitId);
  if (!after || !sameValue(amount, after.planned_amount)) {
    return fail('The budget line did not take the change. Check it in Finance.');
  }
  return {
    success: true,
    data: after,
    message: `Planned amount is now **$${amount.toLocaleString('en-US')}**.`,
  };
};
