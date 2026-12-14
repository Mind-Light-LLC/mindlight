import { financialsApi, programsApi } from '@api';
import type { SavedReportRevision } from '@features/artifacts';
import { loadReportRequests } from '@features/funder-report';
import { letterheadFrom } from '@lib/export/reportStandards';
import type { BoardPackTxn } from '../../../utils/boardMoneyPackModel';
import { captureBrandForReport, personLine } from '../reportBrand';
import { buildBudgetVsActualSnapshot } from './buildBudgetVsActualSnapshot';
import type { BudgetLine, BudgetRecord, ProgramName } from './budgetVsActualModel';

/**
 * Prepare and save version 1 of a Budget vs Actual report. Loaded on the
 * click that needs it, so the budget reads, the report contract and the
 * brand capture stay out of the finance bundle until a person asks.
 *
 * The reads are the same three the Programs budget editor makes: the ONE
 * active budget, its line items, and the programs list. A failed read is an
 * error, never an empty plan. Transactions come from the tab, already loaded.
 */
export interface PrepareBudgetVsActualInput {
  nonprofit: Record<string, unknown>;
  actorId: string;
  transactions: readonly BoardPackTxn[];
  currency: string | null;
}

export interface PreparedBudgetVsActual {
  saved: SavedReportRevision;
  issues: string[];
}

const toNumber = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};
const text = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);

export async function readActiveBudget(nonprofitId: string): Promise<{
  budget: BudgetRecord | null;
  lines: BudgetLine[];
  programs: ProgramName[];
}> {
  const budgetsRes = await financialsApi.listBudgets({
    nonprofit_id: nonprofitId,
    status: 'active',
  });
  if (budgetsRes.error) throw new Error('The budget could not be read. Reload and try again.');
  const raw = ((budgetsRes.data ?? []) as Array<Record<string, unknown>>)[0];
  const budget: BudgetRecord | null = raw
    ? {
        id: String(raw.id ?? ''),
        name: String(raw.name ?? 'Budget'),
        status: String(raw.status ?? 'active'),
        fiscalYear: typeof raw.fiscal_year === 'number' ? raw.fiscal_year : null,
        periodStart: text(raw.period_start),
        periodEnd: text(raw.period_end),
        totalAmount: toNumber(raw.total_amount),
      }
    : null;
  const [itemsRes, programsRes] = await Promise.all([
    budget ? financialsApi.listBudgetLineItems(budget.id) : Promise.resolve(null),
    programsApi.list(nonprofitId),
  ]);
  if (itemsRes?.error || programsRes.error)
    throw new Error('The budget lines or programs could not be read. Reload and try again.');
  const lines = ((itemsRes?.data ?? []) as Array<Record<string, unknown>>).map(
    (item): BudgetLine => ({
      id: String(item.id ?? ''),
      programId: text(item.program_id),
      category: text(item.category),
      plannedAmount: toNumber(item.planned_amount),
    }),
  );
  const envelope = (programsRes.data ?? {}) as { programs?: unknown } | unknown[];
  const list = Array.isArray(envelope)
    ? envelope
    : Array.isArray((envelope as { programs?: unknown }).programs)
      ? ((envelope as { programs: unknown[] }).programs as unknown[])
      : [];
  const programs = (list as Array<Record<string, unknown>>)
    .map((p): ProgramName => ({
      id: String(p.id ?? ''),
      name: String(p.name ?? p.program_name ?? '').trim(),
    }))
    .filter((p) => p.id !== '');
  return { budget, lines, programs };
}

export async function prepareBudgetVsActual(
  input: PrepareBudgetVsActualInput,
): Promise<PreparedBudgetVsActual> {
  const nonprofitId = typeof input.nonprofit.id === 'string' ? input.nonprofit.id : '';
  if (!nonprofitId) throw new Error('Choose an organization before preparing a budget report.');
  const { budget, lines, programs } = await readActiveBudget(nonprofitId);
  if (!budget)
    throw new Error(
      'There is no active budget. Plan the year in Programs, then prepare this report.',
    );
  const letterhead = letterheadFrom(input.nonprofit);
  const { brand, issues } = await captureBrandForReport(input.nonprofit, letterhead);
  const artifactId = crypto.randomUUID();
  const { standards } = letterhead;
  const month = Number(input.nonprofit.fiscal_year_start_month);
  const built = buildBudgetVsActualSnapshot({
    artifactId,
    budget,
    lines,
    programs,
    transactions: input.transactions,
    brand,
    setup: {
      nonprofitId,
      organizationName: letterhead.displayName,
      actorId: input.actorId,
      recipient: 'Board of Directors',
      preparer: personLine(standards.preparer),
      reviewer: personLine(standards.reviewer),
      confirmedAt: new Date().toISOString(),
      currency: (input.currency || 'USD').toUpperCase(),
      fiscalYearStartMonth: Number.isInteger(month) && month >= 1 && month <= 12 ? month : 1,
    },
  });
  if (!built.doc) throw new Error(built.issues.join(' '));
  const { makeCreateRequest, saveReport } = await loadReportRequests();
  const saved = await saveReport(makeCreateRequest(built.doc, crypto.randomUUID()));
  return { saved, issues: [...new Set([...issues, ...built.issues])] };
}
