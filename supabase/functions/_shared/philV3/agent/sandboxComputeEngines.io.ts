/**
 * Pure, zero-I/O deterministic integer-cent and basis-point compute engines
 * for Form 990 functional expense allocation and grant burn projections.
 *
 * Used by `run_computer_sandbox` when `sandboxPort` is absent, unconfigured, or
 * fails soft on timeout so exact financial math is guaranteed locally and on AWS.
 */

import {
  asSandboxRecord,
  type Form990FunctionalSplit,
  type FunctionalExpense990AllocatedItem,
  type FunctionalExpense990LineInput,
  type FunctionalExpense990SandboxResult,
  type FunctionalExpense990TaskInput,
  type GrantBurnProjectionSandboxResult,
  type GrantBurnProjectionTaskInput,
  type GrantBurnVarianceStatus,
  sha256HexPure,
} from './sandboxWorker.io.ts';

export function parseCurrencyToCentsPure(raw: string | number): number | null {
  const trimmed = String(raw ?? '').trim();
  if (trimmed.length === 0) return null;
  let inner = trimmed.replace(/\bUSD\b/gi, '').trim();
  let negative = false;
  if (inner.startsWith('(') && inner.endsWith(')')) {
    negative = true;
    inner = inner.slice(1, -1).trim();
  }
  if (inner.startsWith('-') || inner.startsWith('+')) {
    if (negative) return null;
    negative = inner.startsWith('-');
    inner = inner.slice(1).trim();
  }
  if (inner.startsWith('$')) inner = inner.slice(1).trim();
  if (inner.startsWith('-') || inner.startsWith('+')) {
    if (negative) return null;
    negative = inner.startsWith('-');
    inner = inner.slice(1).trim();
  }
  const match = /^(\d{1,3}(?:,\d{3})*|\d+)(?:\.(\d{1,2}))?$/.exec(inner);
  if (!match) return null;
  const totalBig =
    BigInt(match[1].replace(/,/g, '')) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'));
  const signed = negative && totalBig > 0n ? -totalBig : totalBig;
  const num = Number(signed);
  return Number.isSafeInteger(num) ? num : null;
}

export function formatCentsDecimalPure(cents: number): string {
  const neg = cents < 0;
  const abs = BigInt(neg ? -cents : cents);
  return `${neg ? '-' : ''}${(abs / 100n).toString()}.${String(abs % 100n).padStart(2, '0')}`;
}

export function computeForm990SplitPure(
  programCents: number,
  mgmtCents: number,
  fundraisingCents: number,
): Form990FunctionalSplit {
  const total = programCents + mgmtCents + fundraisingCents;
  const fmt = (bps: number) =>
    `${Math.trunc(bps / 100)}.${String(Math.abs(bps % 100)).padStart(2, '0')}%`;
  if (total <= 0) {
    return {
      programServicesBps: 0,
      managementAndGeneralBps: 0,
      fundraisingBps: 0,
      programServicesPct: '0.00%',
      managementAndGeneralPct: '0.00%',
      fundraisingPct: '0.00%',
    };
  }
  const denom = BigInt(total);
  const buckets = [programCents, mgmtCents, fundraisingCents].map((c, idx) => {
    const scaled = BigInt(c) * 10_000n;
    return { idx, bps: Number(scaled / denom), rem: scaled % denom };
  });
  const leftover = 10_000 - (buckets[0].bps + buckets[1].bps + buckets[2].bps);
  const sorted = [...buckets].sort((a, b) =>
    b.rem !== a.rem ? (b.rem > a.rem ? 1 : -1) : a.idx - b.idx,
  );
  for (let i = 0; i < leftover; i += 1) sorted[i].bps += 1;
  const [p, m, f] = buckets.map((b) => b.bps);
  return {
    programServicesBps: p,
    managementAndGeneralBps: m,
    fundraisingBps: f,
    programServicesPct: fmt(p),
    managementAndGeneralPct: fmt(m),
    fundraisingPct: fmt(f),
  };
}

export function coerceLineItems(raw: unknown): FunctionalExpense990LineInput[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((x) => asSandboxRecord(x))
    .filter((r): r is Record<string, unknown> => r !== null)
    .map((r): FunctionalExpense990LineInput => ({
      description: typeof r.description === 'string' ? r.description : undefined,
      amountCents: typeof r.amountCents === 'number' ? r.amountCents : undefined,
      amountUsd:
        typeof r.amountUsd === 'number' || typeof r.amountUsd === 'string'
          ? r.amountUsd
          : undefined,
      functionalClass: typeof r.functionalClass === 'string' ? r.functionalClass : undefined,
      programBps: typeof r.programBps === 'number' ? r.programBps : undefined,
      managementBps: typeof r.managementBps === 'number' ? r.managementBps : undefined,
      fundraisingBps: typeof r.fundraisingBps === 'number' ? r.fundraisingBps : undefined,
    }));
}

export async function runFunctional990InProcess(
  input: FunctionalExpense990TaskInput,
): Promise<FunctionalExpense990SandboxResult | null> {
  const items: FunctionalExpense990AllocatedItem[] = [];
  let pTotal = 0;
  let mTotal = 0;
  let fTotal = 0;

  if (input.lineItems && input.lineItems.length > 0) {
    for (let i = 0; i < input.lineItems.length; i += 1) {
      const li = input.lineItems[i];
      const cents =
        typeof li.amountCents === 'number' &&
        Number.isSafeInteger(li.amountCents) &&
        li.amountCents >= 0
          ? li.amountCents
          : li.amountUsd !== undefined
            ? parseCurrencyToCentsPure(li.amountUsd)
            : null;
      if (cents === null || cents < 0) return null;
      let p = 0;
      let m = 0;
      let f = 0;
      if (
        typeof li.programBps === 'number' &&
        typeof li.managementBps === 'number' &&
        typeof li.fundraisingBps === 'number' &&
        li.programBps + li.managementBps + li.fundraisingBps === 10_000
      ) {
        const buckets = [li.programBps, li.managementBps, li.fundraisingBps].map((bps, idx) => {
          const num = BigInt(cents) * BigInt(bps);
          return { idx, c: Number(num / 10_000n), r: num % 10_000n };
        });
        const rem = cents - (buckets[0].c + buckets[1].c + buckets[2].c);
        for (const b of [...buckets]
          .sort((a, x) => (x.r !== a.r ? (x.r > a.r ? 1 : -1) : a.idx - x.idx))
          .slice(0, rem)) {
          b.c += 1;
        }
        [p, m, f] = buckets.map((b) => b.c);
      } else {
        const cls = (li.functionalClass ?? '').trim().toLowerCase();
        if (cls === 'program_services' || cls === 'program' || cls === 'programs') p = cents;
        else if (cls === 'management_and_general' || cls === 'management' || cls === 'admin') {
          m = cents;
        } else if (cls === 'fundraising' || cls === 'development') f = cents;
        else return null;
      }
      pTotal += p;
      mTotal += m;
      fTotal += f;
      items.push({
        description: (li.description ?? `Item ${i + 1}`).trim(),
        amountCents: cents,
        programServicesCents: p,
        managementAndGeneralCents: m,
        fundraisingCents: f,
      });
    }
  } else if (input.values && input.values.length >= 3) {
    const parsed = input.values.slice(0, 3).map((v) => parseCurrencyToCentsPure(v.toFixed(2)));
    if (parsed.some((c) => c === null || c < 0)) return null;
    [pTotal, mTotal, fTotal] = parsed as [number, number, number];
  } else {
    return null;
  }

  const totalExpensesCents = pTotal + mTotal + fTotal;
  const allocation = {
    totalExpensesCents,
    programServicesCents: pTotal,
    managementAndGeneralCents: mTotal,
    fundraisingCents: fTotal,
    ...computeForm990SplitPure(pTotal, mTotal, fTotal),
  };
  return {
    operation: 'functional_expense_990',
    requiresHumanConfirmation: true,
    inputSha256: await sha256HexPure(
      JSON.stringify({ values: input.values ?? null, lineItems: input.lineItems ?? null }),
    ),
    outputSha256: await sha256HexPure(JSON.stringify({ allocation, items })),
    allocation,
    items,
  };
}

export async function runGrantBurnInProcess(
  input: GrantBurnProjectionTaskInput,
): Promise<GrantBurnProjectionSandboxResult | null> {
  if (
    !Number.isSafeInteger(input.awardCents) ||
    input.awardCents < 0 ||
    !Number.isSafeInteger(input.spentCents) ||
    input.spentCents < 0 ||
    !Number.isFinite(input.elapsedMonths) ||
    input.elapsedMonths <= 0 ||
    !Number.isFinite(input.totalMonths) ||
    input.totalMonths <= 0
  ) {
    return null;
  }
  const toHundredths = (n: number) => {
    const [w, f] = n.toFixed(2).split('.');
    return { num: Number(`${w}.${f}`), scaled: BigInt(w) * 100n + BigInt(f) };
  };
  const el = toHundredths(input.elapsedMonths);
  const tot = toHundredths(input.totalMonths);
  if (el.scaled <= 0n || tot.scaled <= 0n) return null;

  const remainingAwardCents = input.awardCents - input.spentCents;
  const remainingMonths = tot.scaled > el.scaled ? Number(tot.scaled - el.scaled) / 100 : 0;
  const monthlyBurnRateCents = Number(
    (BigInt(input.spentCents) * 100n + el.scaled / 2n) / el.scaled,
  );
  const cappedEl = el.scaled > tot.scaled ? tot.scaled : el.scaled;
  const targetSpendToDateCents = Number(
    (BigInt(input.awardCents) * cappedEl + tot.scaled / 2n) / tot.scaled,
  );
  const projectedTotalSpendCents = Number(
    (BigInt(input.spentCents) * tot.scaled + el.scaled / 2n) / el.scaled,
  );
  const utilizationBps =
    input.awardCents > 0
      ? Number(
          (BigInt(input.spentCents) * 10_000n + BigInt(input.awardCents) / 2n) /
            BigInt(input.awardCents),
        )
      : 0;
  const scheduleElapsedBps = Number((cappedEl * 10_000n + tot.scaled / 2n) / tot.scaled);
  const paceVarianceBps = utilizationBps - scheduleElapsedBps;
  const remainingRunwayMonths =
    input.spentCents === 0
      ? null
      : remainingAwardCents <= 0
        ? 0
        : Number(
            (BigInt(remainingAwardCents) * el.scaled + BigInt(input.spentCents) / 2n) /
              BigInt(input.spentCents),
          ) / 100;

  let varianceStatus: GrantBurnVarianceStatus = 'on_track';
  if (input.spentCents > input.awardCents) varianceStatus = 'exhausted';
  else if (projectedTotalSpendCents > input.awardCents && paceVarianceBps >= 500) {
    varianceStatus = 'overspend_risk';
  } else if (paceVarianceBps <= -1500) varianceStatus = 'underspend_risk';

  const metrics = {
    awardCents: input.awardCents,
    spentCents: input.spentCents,
    remainingAwardCents,
    elapsedMonths: el.num,
    totalMonths: tot.num,
    remainingMonths,
    monthlyBurnRateCents,
    targetSpendToDateCents,
    projectedTotalSpendCents,
    projectedVarianceCents: input.awardCents - projectedTotalSpendCents,
    scheduleVarianceCents: input.spentCents - targetSpendToDateCents,
    utilizationBps,
    scheduleElapsedBps,
    paceVarianceBps,
    remainingRunwayMonths,
    varianceStatus,
  };
  return {
    operation: 'grant_burn_projection',
    requiresHumanConfirmation: true,
    inputSha256: await sha256HexPure(JSON.stringify(input)),
    outputSha256: await sha256HexPure(JSON.stringify(metrics)),
    metrics,
  };
}
