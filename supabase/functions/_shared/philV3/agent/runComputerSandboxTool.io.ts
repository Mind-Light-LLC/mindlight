/**
 * End-to-end executor and JSON schema for Phil's `run_computer_sandbox` read tool.
 *
 * Supports all 4 real compute operations (`summary_stats`, `functional_expense_split`
 * / `functional_expense_990`, `grant_burn_projection`, `clean_donor_csv`),
 * delegating to `sandboxPort` when configured and falling back deterministically
 * to zero-I/O integer-cent engines on unconfigured or timed-out calls.
 */

import { aggregateSource } from './citableReads.ts';
import {
  coerceLineItems,
  runFunctional990InProcess,
  runGrantBurnInProcess,
} from './sandboxComputeEngines.io.ts';
import { runDonorCsvInProcess } from './sandboxDonorCsv.io.ts';
import {
  asSandboxStrArray,
  type CleanCsvTaskInput,
  type FunctionalExpense990TaskInput,
  type GrantBurnProjectionTaskInput,
  type PhilSandboxWorkerPort,
  SANDBOX_CAPS,
  SandboxBaaFenceError,
  type SandboxTaskInput,
  type SandboxTaskResult,
} from './sandboxWorker.io.ts';
import type { ReadToolResult, RetrievedSource } from './types.ts';

export const RUN_COMPUTER_SANDBOX_TOOL_NAME = 'run_computer_sandbox' as const;

export const RUN_SANDBOX_DESCRIPTION =
  'Compute exact nonprofit arithmetic and donor CSV cleaning. Operations: summary_stats (count, total, mean over values), functional_expense_split or functional_expense_990 (cent-exact Form 990 Program, Management and General, and Fundraising allocation over values or lineItems), grant_burn_projection (cent-exact burn rate, remaining runway, and variance status from awardCents, spentCents, elapsedMonths, totalMonths), and clean_donor_csv (header normalization, currency-to-cents parsing, deduplication, and date/email validation over csvText without fabricating data).';

export const RUN_SANDBOX_PROPERTIES: Record<string, unknown> = {
  operation: {
    type: 'string',
    description:
      'summary_stats, functional_expense_split, functional_expense_990, grant_burn_projection, or clean_donor_csv.',
  },
  label: { type: 'string', description: 'Short label for the computation.' },
  values: { type: 'array', items: { type: 'number' } },
  lineItems: { type: 'array', items: { type: 'object' } },
  awardCents: { type: 'number' },
  spentCents: { type: 'number' },
  elapsedMonths: { type: 'number' },
  totalMonths: { type: 'number' },
  csvText: { type: 'string' },
  requiredColumns: { type: 'array', items: { type: 'string' } },
};

const readStr = (args: Record<string, unknown>, key: string, fallback: string): string => {
  const val = args[key];
  return typeof val === 'string' && val.trim().length > 0 ? val.trim().slice(0, 600) : fallback;
};

async function delegateSandboxPort(
  port: PhilSandboxWorkerPort | null | undefined,
  input: SandboxTaskInput,
): Promise<SandboxTaskResult | null> {
  if (!port) return null;
  try {
    return port.run ? await port.run(input) : await port.execute(input);
  } catch (err) {
    if (err instanceof SandboxBaaFenceError) throw err;
    return null;
  }
}

function centsMapToUsd(centsMap: Readonly<Record<string, number>>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(centsMap)) {
    if (Number.isFinite(v)) out[k] = Number((v / 100).toFixed(2));
  }
  return out;
}

function sandboxCitation(op: string, data: Record<string, unknown>): RetrievedSource[] {
  const base = aggregateSource(RUN_COMPUTER_SANDBOX_TOOL_NAME, { operation: op, ...data });
  if (!base) return [];
  return [
    {
      label: RUN_COMPUTER_SANDBOX_TOOL_NAME,
      snippet: base.snippet,
      evidence: base.snippet,
      citation: {
        kind: 'aggregate',
        read: RUN_COMPUTER_SANDBOX_TOOL_NAME,
        sourceClass: 'verified_internal',
      },
    },
  ];
}

export async function executeRunComputerSandbox(
  args: Record<string, unknown>,
  sandboxPort?: PhilSandboxWorkerPort | null,
): Promise<ReadToolResult> {
  const requested = readStr(args, 'operation', 'summary_stats');
  const label = readStr(args, 'label', 'Calculation');

  if (requested === 'clean_donor_csv' || requested === 'clean_csv') {
    const csvText = typeof args.csvText === 'string' ? args.csvText : '';
    if (csvText.trim().length === 0) {
      return {
        ok: true,
        payload: {
          box: 'shell',
          operation: 'clean_donor_csv',
          available: false,
          requiresHumanConfirmation: true,
          error: 'missing_csv_text',
        },
        retrieved: [],
      };
    }
    const taskInput: CleanCsvTaskInput = {
      operation: 'clean_donor_csv',
      label,
      csvText,
      requiredColumns: asSandboxStrArray(args.requiredColumns),
    };
    const remote = await delegateSandboxPort(sandboxPort, taskInput);
    const resolved =
      remote && (remote.operation === 'clean_donor_csv' || remote.operation === 'clean_csv')
        ? remote
        : await runDonorCsvInProcess(taskInput);
    const amountTotalsUsd = centsMapToUsd(resolved.summary.amountTotalsCents);
    return {
      ok: true,
      payload: {
        box: 'shell',
        operation: 'clean_donor_csv',
        executionMode: remote ? 'aws_sandbox' : 'in_process',
        label,
        requiresHumanConfirmation: true,
        headers: resolved.headers,
        rows: resolved.rows.slice(0, SANDBOX_CAPS.previewRowsMax),
        normalizedCsv: resolved.normalizedCsv,
        issues: resolved.issues,
        summary: resolved.summary,
        provenance: { inputSha256: resolved.inputSha256, outputSha256: resolved.outputSha256 },
        workspaceView: 'https://mindlight.studio/dashboard?tab=donors',
      },
      retrieved: sandboxCitation('clean_donor_csv', {
        summary: resolved.summary,
        amountTotalsUsd,
      }),
    };
  }

  if (requested === 'grant_burn_projection') {
    const taskInput: GrantBurnProjectionTaskInput = {
      operation: 'grant_burn_projection',
      label,
      awardCents: Number(args.awardCents),
      spentCents: Number(args.spentCents),
      elapsedMonths: Number(args.elapsedMonths),
      totalMonths: Number(args.totalMonths),
    };
    const remote = await delegateSandboxPort(sandboxPort, taskInput);
    const resolved =
      remote && remote.operation === 'grant_burn_projection'
        ? remote
        : await runGrantBurnInProcess(taskInput);
    if (!resolved) {
      return {
        ok: true,
        payload: {
          box: 'shell',
          operation: 'grant_burn_projection',
          available: false,
          requiresHumanConfirmation: true,
          error: 'invalid_grant_burn_inputs',
        },
        retrieved: [],
      };
    }
    const m = resolved.metrics;
    const usdMetrics = {
      awardUsd: Number((m.awardCents / 100).toFixed(2)),
      spentUsd: Number((m.spentCents / 100).toFixed(2)),
      remainingAwardUsd: Number((m.remainingAwardCents / 100).toFixed(2)),
      monthlyBurnRateUsd: Number((m.monthlyBurnRateCents / 100).toFixed(2)),
      targetSpendToDateUsd: Number((m.targetSpendToDateCents / 100).toFixed(2)),
      projectedTotalSpendUsd: Number((m.projectedTotalSpendCents / 100).toFixed(2)),
      projectedVarianceUsd: Number((m.projectedVarianceCents / 100).toFixed(2)),
      scheduleVarianceUsd: Number((m.scheduleVarianceCents / 100).toFixed(2)),
      utilizationPct: Number((m.utilizationBps / 100).toFixed(2)),
      scheduleElapsedPct: Number((m.scheduleElapsedBps / 100).toFixed(2)),
    };
    return {
      ok: true,
      payload: {
        box: 'shell',
        operation: 'grant_burn_projection',
        executionMode: remote ? 'aws_sandbox' : 'in_process',
        label,
        requiresHumanConfirmation: true,
        metrics: resolved.metrics,
        provenance: { inputSha256: resolved.inputSha256, outputSha256: resolved.outputSha256 },
        workspaceView: 'https://mindlight.studio/dashboard?tab=grants',
      },
      retrieved: sandboxCitation('grant_burn_projection', {
        inputs: {
          awardCents: taskInput.awardCents,
          spentCents: taskInput.spentCents,
          elapsedMonths: taskInput.elapsedMonths,
          totalMonths: taskInput.totalMonths,
        },
        metrics: m,
        usdMetrics,
      }),
    };
  }

  const rawItems = coerceLineItems(args.lineItems);
  const nums = (Array.isArray(args.values) ? args.values : [])
    .map((v) => Number(v))
    .filter((n) => Number.isFinite(n));

  if (
    requested === 'functional_expense_990' ||
    (requested === 'functional_expense_split' && (rawItems.length > 0 || nums.length >= 3))
  ) {
    const taskInput: FunctionalExpense990TaskInput = {
      operation: 'functional_expense_990',
      label,
      values: nums.length >= 3 ? nums : undefined,
      lineItems: rawItems.length > 0 ? rawItems : undefined,
    };
    const shouldDelegate = requested === 'functional_expense_990' || rawItems.length > 0;
    const remote = shouldDelegate ? await delegateSandboxPort(sandboxPort, taskInput) : null;
    const resolved =
      remote && remote.operation === 'functional_expense_990'
        ? remote
        : await runFunctional990InProcess(taskInput);
    if (resolved) {
      const alloc = resolved.allocation;
      const outOp =
        requested === 'functional_expense_split'
          ? 'functional_expense_split'
          : 'functional_expense_990';
      const metrics = {
        totalExpensesUsd: Number((alloc.totalExpensesCents / 100).toFixed(2)),
        programPct: Number((alloc.programServicesBps / 100).toFixed(2)),
        managementPct: Number((alloc.managementAndGeneralBps / 100).toFixed(2)),
        fundraisingPct: Number((alloc.fundraisingBps / 100).toFixed(2)),
      };
      const usdSplit = {
        programServicesUsd: Number((alloc.programServicesCents / 100).toFixed(2)),
        managementAndGeneralUsd: Number((alloc.managementAndGeneralCents / 100).toFixed(2)),
        fundraisingUsd: Number((alloc.fundraisingCents / 100).toFixed(2)),
      };
      return {
        ok: true,
        payload: {
          box: 'shell',
          operation: outOp,
          executionMode: remote ? 'aws_sandbox' : 'in_process',
          label,
          requiresHumanConfirmation: true,
          metrics,
          allocation: alloc,
          items: resolved.items,
          provenance: { inputSha256: resolved.inputSha256, outputSha256: resolved.outputSha256 },
          workspaceView: 'https://mindlight.studio/dashboard?tab=financials',
        },
        retrieved: sandboxCitation(outOp, {
          values: taskInput.values,
          lineItems: taskInput.lineItems,
          metrics,
          usdSplit,
          allocation: alloc,
        }),
      };
    }
  }

  const total = nums.reduce((a, n) => a + n, 0);
  const count = nums.length;
  const mean = count > 0 ? Number((total / count).toFixed(2)) : 0;
  const statsMetrics = { count, total: Number(total.toFixed(2)), mean };
  return {
    ok: true,
    payload: {
      box: 'shell',
      operation: 'summary_stats',
      executionMode: 'in_process',
      label,
      metrics: statsMetrics,
      workspaceView: 'https://mindlight.studio/dashboard?tab=financials',
    },
    retrieved: sandboxCitation('summary_stats', { values: nums, metrics: statsMetrics }),
  };
}
