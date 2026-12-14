/**
 * The live lookup's SEARCH STAGE: lanes in parallel under `LOOKUP_BUDGET` (rations in
 * shim_registry.json) with an early stop. Web is the one sweep unless
 * `PHIL_GRANT_LIVE_LANES_ENABLED` (default OFF, it changes spend) swaps in the lanes.
 * A failed lane loses that lane; the turn fails only when nothing answered.
 * No `any`. No em dashes.
 */

import {
  GrantLiveScanPortError,
  type GrantLiveScanPort,
  type LiveScanWebResult,
} from './grantLiveScan.port.ts';
import {
  buildCorpusKeySet,
  normalizeUrlKey,
  parseLiveScanCandidates,
  titleFunderKey,
  verifyLiveScanCandidates,
  type LiveScanEnvGetter,
  type VerifiedLiveScanRow,
} from './grantLiveScan.io.ts';
import { EMPTY_FACTS, type CandidateFacts } from './grantDiscoveryLadder.io.ts';
import type { LookupPlan } from './grantLiveScanPlan.ts';
import { isGrantsGovHitExpired, type GrantsGovHit } from './grantsGovSearch.ts';

export const GRANT_LIVE_LANES_FLAG = 'PHIL_GRANT_LIVE_LANES_ENABLED';

export function isLiveLanesEnabled(env: LiveScanEnvGetter): boolean {
  return ['1', 'true', 'on'].includes(env(GRANT_LIVE_LANES_FLAG)?.trim().toLowerCase() ?? '');
}

export const LOOKUP_BUDGET = {
  webLaneTimeoutMs: 60_000,
  federalTimeoutMs: 8_000,
  totalTimeoutMs: 75_000,
  /** The sweep plus six funder verifies, the most the lane ever spent before. */
  maxWebCalls: 7,
  enoughVerified: 8,
  /** Federal awards rarely fit a sub-$5M org: they inform, they do not crowd. */
  maxFederalRows: 3,
} as const;

export class LaneTimeoutError extends Error {
  constructor(label: string, ms: number) {
    super(`lane ${label} timed out after ${ms} ms`);
    this.name = 'LaneTimeoutError';
  }
}

export interface LaneTask<T> {
  label: string;
  costsCall: boolean;
  timeoutMs: number;
  run: () => Promise<T>;
}

type SkipWhy = 'call_budget' | 'stopped_early' | 'total_timeout';
export type LaneOutcome<T> =
  | { label: string; status: 'fulfilled'; value: T }
  | { label: string; status: 'rejected'; reason: unknown }
  | { label: string; status: 'skipped'; why: SkipWhy };

/**
 * Run tasks in parallel under the budget. Outcomes stay in TASK order; every timer is
 * cleared before this resolves.
 */
export function runLanesWithBudget<T>(
  tasks: readonly LaneTask<T>[],
  budget: { maxCalls: number; totalTimeoutMs: number },
  isEnough: (done: readonly T[]) => boolean,
): Promise<{ outcomes: LaneOutcome<T>[]; stoppedEarly: boolean; callsUsed: number }> {
  const outcomes: Array<LaneOutcome<T> | null> = tasks.map(() => null);
  const started: number[] = [];
  let callsUsed = 0;
  tasks.forEach((task, index) => {
    if (task.costsCall && callsUsed >= budget.maxCalls) {
      outcomes[index] = { label: task.label, status: 'skipped', why: 'call_budget' };
      return;
    }
    if (task.costsCall) callsUsed += 1;
    started.push(index);
  });

  return new Promise((resolve) => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    let finished = false;
    let pending = started.length;
    const finish = (why: SkipWhy | null) => {
      if (finished) return;
      finished = true;
      timers.forEach(clearTimeout);
      for (const index of started) {
        if (outcomes[index] === null && why) {
          outcomes[index] = { label: tasks[index].label, status: 'skipped', why };
        }
      }
      const kept = outcomes.filter((entry): entry is LaneOutcome<T> => entry !== null);
      resolve({ outcomes: kept, stoppedEarly: why === 'stopped_early', callsUsed });
    };
    if (pending === 0) return finish(null);
    timers.push(setTimeout(() => finish('total_timeout'), budget.totalTimeoutMs));

    for (const index of started) {
      const task = tasks[index];
      const timeout = new Promise<never>((_, reject) => {
        const err = new LaneTimeoutError(task.label, task.timeoutMs);
        timers.push(setTimeout(() => reject(err), task.timeoutMs));
      });
      Promise.race([Promise.resolve().then(task.run), timeout])
        .then(
          (value): LaneOutcome<T> => ({ label: task.label, status: 'fulfilled', value }),
          (reason: unknown): LaneOutcome<T> => ({ label: task.label, status: 'rejected', reason }),
        )
        .then((outcome) => {
          if (finished) return;
          outcomes[index] = outcome;
          pending -= 1;
          if (pending === 0) return finish(null);
          const done = outcomes.flatMap((o) => (o?.status === 'fulfilled' ? [o.value] : []));
          if (isEnough(done)) finish('stopped_early');
        });
    }
  });
}

/** A Grants.gov hit as a verified row. Grants.gov is the citation; nothing is invented. */
export function grantsGovHitToRow(hit: GrantsGovHit): VerifiedLiveScanRow | null {
  const urlKey = normalizeUrlKey(hit.url);
  if (!urlKey) return null;
  return {
    title: hit.title,
    funderName: hit.agency,
    deadline: hit.closeDate ?? (hit.status === 'forecasted' ? 'Unknown (forecasted)' : 'Unknown'),
    applicationUrl: hit.url,
    whyFit: `Listed on Grants.gov as ${hit.status} and open to nonprofit applicants.`,
    urlKey,
    titleFunderKey: titleFunderKey(hit.title, hit.agency),
    webCitation: {
      kind: 'web',
      sourceId: urlKey,
      url: hit.url,
      title: `${hit.title} (${hit.agency})`,
    },
    source: 'grants_gov',
  };
}

type LaneValue =
  { kind: 'web'; result: LiveScanWebResult } | { kind: 'federal'; rows: VerifiedLiveScanRow[] };

export type LookupSearchOutcome =
  | { kind: 'failed'; reason: unknown }
  | {
      kind: 'ok';
      webResults: LiveScanWebResult[];
      federalRows: VerifiedLiveScanRow[];
      /** Nonprofit eligibility is the filter we sent Grants.gov, so it is a stated fact. */
      federalFacts: CandidateFacts;
    };

export async function runLookupSearch(args: {
  port: GrantLiveScanPort;
  env: LiveScanEnvGetter;
  plan: LookupPlan;
  systemInstruction: string;
  sweepText: string;
  funderQueries: ReadonlyArray<{ label: string; userText: string }>;
  now: Date;
}): Promise<LookupSearchOutcome> {
  const { port, plan, systemInstruction, now } = args;
  const web = (label: string, userText: string): LaneTask<LaneValue> => ({
    label,
    costsCall: true,
    timeoutMs: LOOKUP_BUDGET.webLaneTimeoutMs,
    run: async () => ({
      kind: 'web',
      result: await port.searchWeb({ systemInstruction, userText }),
    }),
  });
  const lanes = isLiveLanesEnabled(args.env)
    ? plan.lanes.flatMap((lane) => (lane.kind === 'web' ? [web(lane.id, lane.userText)] : []))
    : [];
  const tasks = lanes.length > 0 ? lanes : [web('sweep', args.sweepText)];
  for (const funder of args.funderQueries) tasks.push(web(funder.label, funder.userText));

  const federal = plan.lanes.find((lane) => lane.kind === 'grants_gov');
  const searchGrantsGov = port.searchGrantsGov;
  if (federal?.kind === 'grants_gov' && searchGrantsGov) {
    tasks.push({
      label: 'federal',
      costsCall: false,
      timeoutMs: LOOKUP_BUDGET.federalTimeoutMs,
      run: async () => ({
        kind: 'federal',
        rows: (await searchGrantsGov.call(port, federal.request))
          .filter((hit) => !isGrantsGovHitExpired(hit, now))
          .slice(0, LOOKUP_BUDGET.maxFederalRows)
          .flatMap((hit) => grantsGovHitToRow(hit) ?? []),
      }),
    });
  }

  const run = await runLanesWithBudget(
    tasks,
    { maxCalls: LOOKUP_BUDGET.maxWebCalls, totalTimeoutMs: LOOKUP_BUDGET.totalTimeoutMs },
    (done) => countVerified(done, now) >= LOOKUP_BUDGET.enoughVerified,
  );
  const webResults: LiveScanWebResult[] = [];
  const federalRows: VerifiedLiveScanRow[] = [];
  let failure: unknown = null;
  for (const outcome of run.outcomes) {
    if (outcome.status === 'fulfilled' && outcome.value.kind === 'web') {
      webResults.push(outcome.value.result);
    } else if (outcome.status === 'fulfilled' && outcome.value.kind === 'federal') {
      federalRows.push(...outcome.value.rows);
    } else if (outcome.status === 'rejected' && outcome.label !== 'federal') {
      failure ??= outcome.reason;
    }
  }
  if (webResults.length === 0 && federalRows.length === 0) {
    return { kind: 'failed', reason: failure ?? new LaneTimeoutError('all', 0) };
  }
  return {
    kind: 'ok',
    webResults,
    federalRows,
    federalFacts: { ...EMPTY_FACTS, eligibleApplicantTypes: ['nonprofit'] },
  };
}

/** Verified rows across finished lanes, federal capped, for the early stop. */
function countVerified(done: readonly LaneValue[], now: Date): number {
  return done.reduce((total, value) => {
    if (value.kind === 'federal')
      return total + Math.min(value.rows.length, LOOKUP_BUDGET.maxFederalRows);
    const cited = value.result.citations.map((citation) => citation.url);
    const parsed = parseLiveScanCandidates(value.result.text);
    return total + verifyLiveScanCandidates(parsed, cited, now).verified.length;
  }, 0);
}

/**
 * What the org already holds, as dedupe keys: org-scoped `loadTrackedKeys` first, a
 * legacy `loadCorpusKeyRows` only for older ports. A read failure degrades to empty.
 */
export async function loadOrgTrackedKeys(
  port: GrantLiveScanPort,
  nonprofitId: string,
): Promise<{ known: Set<string>; dismissed: Set<string> }> {
  try {
    if (port.loadTrackedKeys) {
      const keys = await port.loadTrackedKeys(nonprofitId);
      const dismissed = new Set(keys.dismissedUrls.flatMap((url) => normalizeUrlKey(url) ?? []));
      return { known: buildCorpusKeySet(keys.tracked), dismissed };
    }
    if (port.loadCorpusKeyRows) {
      return { known: buildCorpusKeySet(await port.loadCorpusKeyRows()), dismissed: new Set() };
    }
  } catch (err) {
    if (!(err instanceof GrantLiveScanPortError)) throw err;
  }
  return { known: new Set(), dismissed: new Set() };
}
