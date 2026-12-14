/**
 * Client write for Phil's grant budget fix (cell T9): `grant_budget_rebalance`
 * moves an amount, in integer cents, from one line of a grant budget to another
 * line of the same budget. The budget's total never changes.
 *
 * THE BUDGET. One `grant_data_tables` record is one budget section of one grant
 * application. Its lines are the entries of `rows`, each with an `id` and an
 * `amount_cents` cell (`{ raw: '120000' }` as the budget editor saves it, or a
 * bare integer). Columns attested live in this cell's schema attestation.
 *
 * WHEN THIS RUNS. Only after approval, through the existing approval path:
 * Phil stages it on the Edge with a fail-closed Edge handler, the work-item
 * bridge files it for approval, and `assistantActions.executeWorkItem` claims
 * the approval (`work-item-approve`, approver floor) before it calls this
 * handler with `executeImmediately` set. Without that flag it refuses.
 *
 * REFUSALS, each writing nothing:
 *   - the two lines sit in different budgets, or in different grants,
 *   - the amount is not a positive whole number of cents, or is larger than the
 *     line it comes from,
 *   - either line no longer holds what Phil read (`from_cents_now`,
 *     `to_cents_now`): the stale check,
 *   - the budget was saved again between this read and the write: the update is
 *     conditioned on the `updated_at` it read, so a concurrent save matches no
 *     row and is refused as stale.
 *
 * TENANT SCOPE. Every read and write is constrained to `nonprofitId` (the work
 * item's own org) and runs as the signed-in approver under RLS (team members of
 * the org only). No hard delete. No `any`, no em dashes.
 */

import api from '../../../client';
import type { AssistantActionHandler, AssistantActionResult } from '../../assistantActionsTypes';
import { STALE_REFUSAL } from './grantsEditStale';

interface DbResult {
  data: unknown;
  error: { message: string } | null;
}
interface Query extends PromiseLike<DbResult> {
  select(columns: string): Query;
  eq(column: string, value: string): Query;
  is(column: string, value: null): Query;
  limit(count: number): Query;
  maybeSingle(): PromiseLike<DbResult>;
}
interface Table {
  select(columns: string): Query;
  update(values: Record<string, unknown>): Query;
}
interface BudgetClient {
  from(table: string): Table;
  auth: { getUser(): Promise<{ data: { user: { id: string } | null } | null }> };
}

type BudgetRow = Record<string, unknown>;

interface RebalanceArgs {
  fromBudgetId: string;
  fromLineId: string;
  toBudgetId: string;
  toLineId: string;
  amountCents: number;
  fromCentsNow: number;
  toCentsNow: number;
}

/** One line before and after the move. */
interface LineMove {
  lineId: string;
  label: string;
  beforeCents: number;
  afterCents: number;
}

type MovePlan =
  | { kind: 'ok'; rows: BudgetRow[]; from: LineMove; to: LineMove; totalCents: number }
  | { kind: 'stale' }
  | { kind: 'refused'; message: string };

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function wholeCents(value: unknown, minimum: number): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum
    ? value
    : null;
}

/** The validated args, or the sentence saying what is missing. */
function readRebalanceArgs(payload: Record<string, unknown>): RebalanceArgs | string {
  const ids = {
    fromBudgetId: text(payload.from_budget_id),
    fromLineId: text(payload.from_line_id),
    toBudgetId: text(payload.to_budget_id),
    toLineId: text(payload.to_line_id),
  };
  if (Object.values(ids).some((id) => !id)) return 'I need both budget lines to move money.';
  const amountCents = wholeCents(payload.amount_cents, 1);
  if (amountCents === null) return 'The amount to move must be a positive whole number of cents.';
  const fromCentsNow = wholeCents(payload.from_cents_now, 0);
  const toCentsNow = wholeCents(payload.to_cents_now, 0);
  if (fromCentsNow === null || toCentsNow === null) {
    return 'I need the amounts both lines held when Phil read them.';
  }
  if (ids.fromBudgetId === ids.toBudgetId && ids.fromLineId === ids.toLineId) {
    return 'Moving money from a line to itself changes nothing.';
  }
  return { ...ids, amountCents, fromCentsNow, toCentsNow };
}

/** A cell as the budget editor stores it: `{ raw }`, or a bare value. */
function cellRaw(value: unknown): unknown {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as { raw?: unknown }).raw
    : value;
}

/**
 * Stored integer cents. An empty amount is 0, as the budget editor reads it;
 * anything else that is not a whole number of cents is null.
 */
function lineCents(row: BudgetRow): number | null {
  const raw = cellRaw(row.amount_cents);
  if (raw === undefined || raw === null || raw === '') return 0;
  if (typeof raw === 'number') return Number.isSafeInteger(raw) ? raw : null;
  if (typeof raw === 'string' && /^-?\d+$/.test(raw.trim())) {
    const n = Number(raw.trim());
    return Number.isSafeInteger(n) ? n : null;
  }
  return null;
}

/** The same cell shape with a new amount, so the editor reads it back unchanged. */
function withCents(row: BudgetRow, cents: number): BudgetRow {
  const cell = row.amount_cents;
  const next =
    cell && typeof cell === 'object' && !Array.isArray(cell)
      ? { ...(cell as Record<string, unknown>), raw: String(cents) }
      : typeof cell === 'string'
        ? String(cents)
        : cents;
  return { ...row, amount_cents: next };
}

function lineId(row: BudgetRow): string {
  const raw = cellRaw(row.id);
  return typeof raw === 'string' ? raw : '';
}

function lineLabel(row: BudgetRow): string {
  const raw = cellRaw(row.category) ?? cellRaw(row.line_item);
  return typeof raw === 'string' && raw.trim() ? raw.trim() : 'an unnamed line';
}

/** Sum of every line that holds whole cents; null when any line does not. */
function totalCents(rows: readonly BudgetRow[]): number | null {
  let total = 0;
  for (const row of rows) {
    const cents = lineCents(row);
    if (cents === null) return null;
    total += cents;
  }
  return total;
}

/**
 * The budget rows after moving `amountCents` from one line to the other. Pure.
 * Stale when either line no longer holds what Phil read; refused when a line is
 * missing, is not stored in cents, or holds less than the amount.
 */
function movedRows(rows: readonly BudgetRow[], args: RebalanceArgs): MovePlan {
  const fromIndex = rows.findIndex((row) => lineId(row) === args.fromLineId);
  const toIndex = rows.findIndex((row) => lineId(row) === args.toLineId);
  if (fromIndex < 0 || toIndex < 0) {
    return { kind: 'refused', message: 'I could not find both lines in that budget.' };
  }
  const before = totalCents(rows);
  const fromCents = lineCents(rows[fromIndex]);
  const toCents = lineCents(rows[toIndex]);
  if (before === null || fromCents === null || toCents === null) {
    return { kind: 'refused', message: 'That budget has lines I cannot read as whole cents.' };
  }
  if (fromCents !== args.fromCentsNow || toCents !== args.toCentsNow) return { kind: 'stale' };
  if (args.amountCents > fromCents) {
    return {
      kind: 'refused',
      message: `That is more than ${lineLabel(rows[fromIndex])} holds.`,
    };
  }
  const next = rows.map((row, index) => {
    if (index === fromIndex) return withCents(row, fromCents - args.amountCents);
    if (index === toIndex) return withCents(row, toCents + args.amountCents);
    return row;
  });
  if (totalCents(next) !== before) {
    return { kind: 'refused', message: 'That move would change the budget total.' };
  }
  const move = (index: number, beforeCents: number, afterCents: number): LineMove => ({
    lineId: lineId(rows[index]),
    label: lineLabel(rows[index]),
    beforeCents,
    afterCents,
  });
  return {
    kind: 'ok',
    rows: next,
    from: move(fromIndex, fromCents, fromCents - args.amountCents),
    to: move(toIndex, toCents, toCents + args.amountCents),
    totalCents: before,
  };
}

const TABLES = 'grant_data_tables';
const NOTHING = 'Nothing changed.';

interface BudgetTable {
  id: string;
  applicationId: string;
  rows: BudgetRow[];
  updatedAt: string;
}

function client(): BudgetClient | null {
  return (api.supabase as unknown as BudgetClient | null | undefined) ?? null;
}

function refuse(message: string): AssistantActionResult {
  return { success: false, data: null, message };
}

function firstRow(data: unknown): Record<string, unknown> | null {
  if (Array.isArray(data)) return (data[0] as Record<string, unknown> | undefined) ?? null;
  return data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
}

/** One live budget table by id, constrained to the caller's org. */
async function readBudget(
  db: BudgetClient,
  id: string,
  nonprofitId: string,
): Promise<BudgetTable | string> {
  const res = await db
    .from(TABLES)
    .select('id, application_id, rows, updated_at')
    .eq('id', id)
    .eq('nonprofit_id', nonprofitId)
    .is('deleted_at', null)
    .limit(1);
  if (res.error) return `I could not read that budget. ${NOTHING}`;
  const row = firstRow(res.data);
  if (!row) return `I could not find that budget in this workspace. ${NOTHING}`;
  const { application_id: applicationId, rows, updated_at: updatedAt } = row;
  if (typeof applicationId !== 'string' || typeof updatedAt !== 'string' || !Array.isArray(rows)) {
    return `I could not read that budget. ${NOTHING}`;
  }
  return { id, applicationId, rows: rows as BudgetRow[], updatedAt };
}

/** The budget both lines sit in, or the refusal when they sit in two. */
async function readOneBudget(
  db: BudgetClient,
  args: RebalanceArgs,
  nonprofitId: string,
): Promise<BudgetTable | string> {
  const from = await readBudget(db, args.fromBudgetId, nonprofitId);
  if (typeof from === 'string' || args.toBudgetId === args.fromBudgetId) return from;
  const to = await readBudget(db, args.toBudgetId, nonprofitId);
  if (typeof to === 'string') return to;
  if (to.applicationId !== from.applicationId) {
    return `Those lines belong to two different grants. I only move money between lines of one grant's budget. ${NOTHING}`;
  }
  return `Those lines sit in two different budget tables. I only move money within one budget table, so its total stays the same. ${NOTHING}`;
}

export const rebalanceBudget: AssistantActionHandler = async (payload, nonprofitId) => {
  if (payload.executeImmediately !== true) {
    return refuse(`This budget fix runs only from an approved request. ${NOTHING}`);
  }
  const db = client();
  if (!db || !nonprofitId) return refuse(`I need an active workspace for that. ${NOTHING}`);
  const args = readRebalanceArgs(payload);
  if (typeof args === 'string') return refuse(`${args} ${NOTHING}`);

  const budget = await readOneBudget(db, args, nonprofitId);
  if (typeof budget === 'string') return refuse(budget);
  const plan = movedRows(budget.rows, args);
  if (plan.kind === 'stale') return refuse(STALE_REFUSAL);
  if (plan.kind === 'refused') return refuse(`${plan.message} ${NOTHING}`);

  const { data: auth } = await db.auth.getUser();
  const userId = auth?.user?.id;
  if (!userId) return refuse(`I could not confirm who is approving this. ${NOTHING}`);

  // Compare-and-swap on the `updated_at` read above: a save in between matches no row.
  const res = await db
    .from(TABLES)
    .update({ rows: plan.rows, updated_by: userId })
    .eq('id', budget.id)
    .eq('nonprofit_id', nonprofitId)
    .eq('updated_at', budget.updatedAt)
    .select('id')
    .maybeSingle();
  if (res.error) {
    return refuse(`I could not save that change; you may not have access to edit it. ${NOTHING}`);
  }
  if (!firstRow(res.data)) return refuse(STALE_REFUSAL);
  const { from, to, totalCents } = plan;
  return {
    success: true,
    data: { id: budget.id, applicationId: budget.applicationId, from, to, totalCents },
    message: `Moved ${dollars(args.amountCents)} from ${from.label} to ${to.label}. The budget total stays ${dollars(totalCents)}.`,
  };
};

function dollars(cents: number): string {
  return (cents / 100).toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  });
}

export const grantBudgetHandlers: Record<string, AssistantActionHandler> = {
  grant_budget_rebalance: rebalanceBudget,
};
