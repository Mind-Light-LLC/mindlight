/**
 * Authenticated, AWS BAA-fenced Edge client (`createPhilSandboxWorkerPort`) and
 * in-turn read tool (`createSandboxComputeReadTool`) for `philSandboxWorker`.
 *
 * Refuses non-BAA hosts fail-closed, degrades cleanly when unconfigured or on
 * 15s timeout, never logs or echoes `secret`, and stamps `requiresHumanConfirmation: true`.
 */

import { fetchGuardedRedirects } from '../../ssrfGuard.ts';
import type { ProviderTool } from '../providers/types.ts';
import { coerceLineItems } from './sandboxComputeEngines.io.ts';
import type { AgentReadTool, ReadToolContext, ReadToolResult, RetrievedSource } from './types.ts';
import {
  asSandboxRecord,
  asSandboxStrArray,
  assertSandboxBaaEndpoint,
  type FunctionalExpenseClass,
  parseSandboxWireResult,
  type PhilSandboxWorkerPort,
  SANDBOX_CAPS,
  SANDBOX_SECRET_HEADER,
  SandboxBaaFenceError,
  type SandboxBudgetAllocationInput,
  type SandboxBudgetExpenseInput,
  type SandboxTaskInput,
  type SandboxTaskResult,
  sha256HexPure,
} from './sandboxWorker.io.ts';

export const SANDBOX_COMPUTE_READ_TOOL_NAME = 'run_ephemeral_sandbox_compute' as const;
export type SandboxFetchImpl = (input: string, init: RequestInit) => Promise<Response>;

export interface CreatePhilSandboxWorkerPortOptions {
  readonly serviceUrl: string;
  readonly secret: string;
  readonly allowLocalhost?: boolean;
  readonly timeoutMs?: number;
  readonly fetchImpl?: SandboxFetchImpl;
}

const VALID_CLASSES = new Set<FunctionalExpenseClass>([
  'program_services',
  'management_and_general',
  'fundraising',
]);

export function createPhilSandboxWorkerPort(
  opts: CreatePhilSandboxWorkerPortOptions,
): PhilSandboxWorkerPort {
  const rawUrl = (opts.serviceUrl ?? '').trim();
  const secret = (opts.secret ?? '').trim();
  const endpoint =
    rawUrl.length > 0
      ? assertSandboxBaaEndpoint(rawUrl, { allowLocalhost: opts.allowLocalhost === true })
      : '';
  const timeoutMs =
    typeof opts.timeoutMs === 'number' && opts.timeoutMs > 0
      ? Math.min(opts.timeoutMs, SANDBOX_CAPS.requestTimeoutMs)
      : SANDBOX_CAPS.requestTimeoutMs;
  const doFetch: SandboxFetchImpl =
    opts.fetchImpl ?? ((url, init) => fetchGuardedRedirects(url, init, { maxRedirects: 0 }));

  const execute = async (input: SandboxTaskInput): Promise<SandboxTaskResult | null> => {
    if (endpoint.length === 0 || secret.length === 0) return null;
    if (
      input.operation === 'program_budget_table' &&
      input.allocations.length + input.expenses.length > SANDBOX_CAPS.maxRows
    ) {
      return null;
    }
    if (
      input.operation === 'functional_expense_990' &&
      (input.lineItems?.length ?? 0) > SANDBOX_CAPS.maxRows
    ) {
      return null;
    }
    const bodyJson = JSON.stringify(input);
    if (new TextEncoder().encode(bodyJson).byteLength > SANDBOX_CAPS.maxPayloadBytes) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await doFetch(endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-amz-content-sha256': await sha256HexPure(bodyJson),
          [SANDBOX_SECRET_HEADER]: secret,
        },
        body: bodyJson,
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const parsed = asSandboxRecord(await res.json());
      return parsed ? parseSandboxWireResult(parsed) : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  return { execute, run: execute };
}

function coerceTaskInput(args: Record<string, unknown>): SandboxTaskInput | null {
  const op = typeof args.operation === 'string' ? args.operation.trim() : '';
  const label = typeof args.label === 'string' ? args.label.trim().slice(0, 160) : undefined;
  if (op === 'clean_csv' || op === 'clean_donor_csv') {
    if (typeof args.csvText !== 'string' || args.csvText.trim().length === 0) return null;
    return {
      operation: op,
      label,
      csvText: args.csvText,
      requiredColumns: asSandboxStrArray(args.requiredColumns),
      amountColumns: asSandboxStrArray(args.amountColumns),
      dateColumns: asSandboxStrArray(args.dateColumns),
      emailColumns: asSandboxStrArray(args.emailColumns),
    };
  }
  if (op === 'functional_expense_990') {
    const values = Array.isArray(args.values)
      ? args.values.map((v) => Number(v)).filter((n) => Number.isFinite(n))
      : undefined;
    const lineItems = coerceLineItems(args.lineItems);
    if ((!values || values.length < 3) && lineItems.length === 0) return null;
    return {
      operation: 'functional_expense_990',
      label,
      values,
      lineItems: lineItems.length > 0 ? lineItems : undefined,
    };
  }
  if (op === 'grant_burn_projection') {
    if (
      !Number.isSafeInteger(args.awardCents) ||
      !Number.isSafeInteger(args.spentCents) ||
      typeof args.elapsedMonths !== 'number' ||
      typeof args.totalMonths !== 'number'
    ) {
      return null;
    }
    return {
      operation: 'grant_burn_projection',
      label,
      awardCents: args.awardCents as number,
      spentCents: args.spentCents as number,
      elapsedMonths: args.elapsedMonths,
      totalMonths: args.totalMonths,
    };
  }
  if (op !== 'program_budget_table') return null;
  if (!Array.isArray(args.allocations) || !Array.isArray(args.expenses)) return null;
  const allocations: SandboxBudgetAllocationInput[] = [];
  for (const raw of args.allocations) {
    const r = asSandboxRecord(raw);
    if (!r || typeof r.programId !== 'string' || !Number.isSafeInteger(r.allocatedCents)) {
      return null;
    }
    allocations.push({
      programId: r.programId,
      programName: typeof r.programName === 'string' ? r.programName : undefined,
      grantId: typeof r.grantId === 'string' ? r.grantId : undefined,
      restricted: typeof r.restricted === 'boolean' ? r.restricted : undefined,
      allocatedCents: r.allocatedCents as number,
    });
  }
  const expenses: SandboxBudgetExpenseInput[] = [];
  for (const raw of args.expenses) {
    const r = asSandboxRecord(raw);
    const fc = typeof r?.functionalClass === 'string' ? r.functionalClass : '';
    if (
      !r ||
      !VALID_CLASSES.has(fc as FunctionalExpenseClass) ||
      !Number.isSafeInteger(r.amountCents)
    ) {
      return null;
    }
    expenses.push({
      id: typeof r.id === 'string' ? r.id : undefined,
      programId: typeof r.programId === 'string' ? r.programId : undefined,
      programName: typeof r.programName === 'string' ? r.programName : undefined,
      grantId: typeof r.grantId === 'string' ? r.grantId : undefined,
      restricted: typeof r.restricted === 'boolean' ? r.restricted : undefined,
      functionalClass: fc as FunctionalExpenseClass,
      amountCents: r.amountCents as number,
    });
  }
  const indirectRateBps =
    typeof args.indirectRateBps === 'number' && Number.isInteger(args.indirectRateBps)
      ? args.indirectRateBps
      : 0;
  return { operation: 'program_budget_table', label, allocations, expenses, indirectRateBps };
}

function summarizeSandboxResult(res: SandboxTaskResult): string {
  switch (res.operation) {
    case 'clean_csv':
    case 'clean_donor_csv':
      return `totalRows: ${res.summary.totalRows}, cleanRows: ${res.summary.cleanRows}, malformedRows: ${res.summary.malformedRows}, duplicateRows: ${res.summary.duplicateRows}, amountTotalsCents: ${JSON.stringify(res.summary.amountTotalsCents)}`;
    case 'functional_expense_990':
      return `totalExpensesCents: ${res.allocation.totalExpensesCents}, programServicesPct: ${res.allocation.programServicesPct}, managementAndGeneralPct: ${res.allocation.managementAndGeneralPct}, fundraisingPct: ${res.allocation.fundraisingPct}`;
    case 'grant_burn_projection':
      return `awardCents: ${res.metrics.awardCents}, spentCents: ${res.metrics.spentCents}, monthlyBurnRateCents: ${res.metrics.monthlyBurnRateCents}, projectedTotalSpendCents: ${res.metrics.projectedTotalSpendCents}, varianceStatus: ${res.metrics.varianceStatus}`;
    case 'program_budget_table':
      return `allocatedCents: ${res.totals.allocatedCents}, directExpensesCents: ${res.totals.directExpensesCents}, indirectCents: ${res.totals.indirectCents}, totalCostCents: ${res.totals.totalCostCents}, restrictedRemainingCents: ${res.totals.restrictedRemainingCents}, budgetRemainingCents: ${res.totals.budgetRemainingCents}, programServicesPct: ${res.totals.form990FunctionalSplit.programServicesPct}`;
  }
}

function toRetrievedSource(res: SandboxTaskResult): RetrievedSource {
  const detail = summarizeSandboxResult(res);
  const snippet =
    `${SANDBOX_COMPUTE_READ_TOOL_NAME} (${res.operation}): ${detail}, inputSha256: ${res.inputSha256}, outputSha256: ${res.outputSha256}`.slice(
      0,
      SANDBOX_CAPS.snippetCharsMax,
    );
  return {
    label: SANDBOX_COMPUTE_READ_TOOL_NAME,
    snippet,
    evidence: detail,
    citation: {
      kind: 'aggregate',
      read: SANDBOX_COMPUTE_READ_TOOL_NAME,
      sourceClass: 'verified_internal',
    },
  };
}

const SANDBOX_TOOL_SCHEMA: ProviderTool = {
  name: SANDBOX_COMPUTE_READ_TOOL_NAME,
  description:
    'Run deterministic CSV normalization (clean_csv, clean_donor_csv), cent-exact Form 990 splits (functional_expense_990), grant burn projections (grant_burn_projection), or multi-program budget tables (program_budget_table) inside the zero-egress sandbox. Outputs require human confirmation before persistence.',
  inputSchema: {
    type: 'object',
    properties: {
      operation: { type: 'string' },
      label: { type: 'string' },
      csvText: { type: 'string' },
      requiredColumns: { type: 'array', items: { type: 'string' } },
      amountColumns: { type: 'array', items: { type: 'string' } },
      dateColumns: { type: 'array', items: { type: 'string' } },
      emailColumns: { type: 'array', items: { type: 'string' } },
      values: { type: 'array', items: { type: 'number' } },
      lineItems: { type: 'array', items: { type: 'object' } },
      awardCents: { type: 'number' },
      spentCents: { type: 'number' },
      elapsedMonths: { type: 'number' },
      totalMonths: { type: 'number' },
      allocations: { type: 'array', items: { type: 'object' } },
      expenses: { type: 'array', items: { type: 'object' } },
      indirectRateBps: { type: 'number' },
    },
    required: ['operation'],
  },
};

export function createSandboxComputeReadTool(port: PhilSandboxWorkerPort): AgentReadTool {
  const unavailable = (note: string): ReadToolResult => ({
    ok: true,
    payload: { available: false, requiresHumanConfirmation: true, note },
    retrieved: [],
  });
  return {
    tool: SANDBOX_TOOL_SCHEMA,
    capabilityName: SANDBOX_COMPUTE_READ_TOOL_NAME,
    slowMs: SANDBOX_CAPS.requestTimeoutMs,
    async run(args: Record<string, unknown>, _ctx: ReadToolContext): Promise<ReadToolResult> {
      const taskInput = coerceTaskInput(args);
      if (!taskInput) {
        return unavailable('Provide valid sandbox compute inputs within integer-cent bounds.');
      }
      let result: SandboxTaskResult | null;
      try {
        result = port.run ? await port.run(taskInput) : await port.execute(taskInput);
      } catch (err) {
        if (err instanceof SandboxBaaFenceError) throw err;
        result = null;
      }
      if (!result) {
        return unavailable(
          'Compute sandbox was unavailable or refused oversized input. Do not guess figures.',
        );
      }
      const boundedResult =
        result.operation === 'clean_csv' || result.operation === 'clean_donor_csv'
          ? { ...result, rows: result.rows.slice(0, SANDBOX_CAPS.previewRowsMax) }
          : result;
      return {
        ok: true,
        payload: {
          available: true,
          box: 'shell',
          operation: result.operation,
          requiresHumanConfirmation: true,
          reviewNote:
            'Sandbox-derived structure requires editable human review and explicit confirmation before persistence.',
          provenance: {
            inputSha256: result.inputSha256,
            outputSha256: result.outputSha256,
            citationMarker: `[aggregate:${SANDBOX_COMPUTE_READ_TOOL_NAME}]`,
          },
          result: boundedResult,
        },
        retrieved: [toRetrievedSource(result)],
      };
    },
  };
}
