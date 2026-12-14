/**
 * Durable steps for a widget task run (Phil v1 B1 and D3, tracker AO4/AO5).
 *
 * A run is a sequence of steps: the model turn, each governed write, the run
 * record. Each step has a deterministic idempotency key,
 * `runKey:stepIndex:tool:sha256(args)`. Its result is saved before the next
 * step starts, so a retried or resumed attempt REPLAYS a saved step from the
 * ledger instead of running it again. A step that started and never saved (a
 * crash between the write and its checkpoint) is run again with the SAME key,
 * which the governed write path treats as a repeat and answers with the first
 * receipt.
 *
 * The boundaries are what a Temporal activity would be (AO12): a named call
 * with deterministic input and a recorded result.
 *
 * Domain fact, not a model fact: a run's progress is a record about the org's
 * work. No `any`, no em dashes.
 */

export type StepStatus = 'started' | 'succeeded' | 'cancelled';

/** One saved step, as the ledger returns it. */
export interface StepRow {
  stepIndex: number;
  tool: string;
  idempotencyKey: string;
  status: StepStatus;
  /** The saved result. Present only when `succeeded`. */
  result: unknown;
}

export interface BeginStep {
  nonprofitId: string;
  runKey: string;
  stepIndex: number;
  tool: string;
  argsHash: string;
  idempotencyKey: string;
  jobId: string | null;
}

/** Where steps are kept. Real impl in `stepLedger.ts`; tests may use memory. */
export interface StepLedger {
  /** Every live step of the run, any order. Throws when the read fails. */
  list(nonprofitId: string, runKey: string): Promise<StepRow[]>;
  /** Records that a step started. A repeat of the same key is a no-op. Throws on failure. */
  begin(step: BeginStep): Promise<void>;
  /** Saves the result and marks the step succeeded. Throws on failure. */
  complete(nonprofitId: string, idempotencyKey: string, result: unknown): Promise<void>;
  /** Marks every unfinished step at or after `fromIndex` cancelled (a declined approval). */
  cancelFrom(nonprofitId: string, runKey: string, fromIndex: number): Promise<number>;
}

export class StepPersistenceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StepPersistenceError';
  }
}

/** An attempt reached a saved index with different arguments: the run would fork. */
export class StepMismatchError extends Error {
  constructor(
    readonly stepIndex: number,
    readonly saved: string,
    readonly attempted: string,
  ) {
    super(`step ${stepIndex} was saved as ${saved}, this attempt is ${attempted}`);
    this.name = 'StepMismatchError';
  }
}

/** A step the run already cancelled (a decline). Nothing at or past it may run. */
export class StepCancelledError extends Error {
  constructor(readonly stepIndex: number) {
    super(`step ${stepIndex} was cancelled`);
    this.name = 'StepCancelledError';
  }
}

/** JSON with sorted keys, so `{a,b}` and `{b,a}` hash the same. Undefined is dropped. */
export function stableJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value === undefined ? null : value);
  }
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`).join(',')}}`;
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * A row id derived from a step key: the same key always yields the same uuid,
 * so a write retried under that key collides with its first insert. Shaped as
 * an RFC 9562 version 8 (custom) uuid.
 */
export async function uuidFromKey(key: string): Promise<string> {
  const hex = (await sha256Hex(key)).slice(0, 32).split('');
  hex[12] = '8';
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const h = hex.join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const TOOL_SHAPE = /^[a-z][a-z0-9_.:-]{0,79}$/;

/** The step's identity: run key, index, tool and a hash of its arguments. */
export async function stepIdempotencyKey(
  runKey: string,
  stepIndex: number,
  tool: string,
  args: unknown,
): Promise<{ key: string; argsHash: string }> {
  const argsHash = await sha256Hex(stableJson(args));
  return { key: `${runKey}:${stepIndex}:${tool}:${argsHash}`, argsHash };
}

/** What a step body receives: the key to hand to any governed write it makes. */
export interface StepContext {
  idempotencyKey: string;
  stepIndex: number;
}

export interface StepCursor {
  readonly runKey: string;
  /** Runs (or replays) the next step. `args` must be deterministic for the attempt. */
  step<T>(tool: string, args: unknown, exec: (ctx: StepContext) => Promise<T>): Promise<T>;
  /** The index the next step will take. */
  readonly nextIndex: number;
  /** Tools replayed from the ledger this attempt, in order. */
  readonly replayed: readonly string[];
  /** Tools executed this attempt, in order. */
  readonly executed: readonly string[];
}

export interface StepCursorInput {
  ledger: StepLedger;
  nonprofitId: string;
  runKey: string;
  jobId: string | null;
  /** The first index this attempt takes. 0 for a fresh run, above 0 for a resume. */
  startIndex: number;
  /** The run's saved steps, from `ledger.list`. */
  prior: readonly StepRow[];
}

export function createStepCursor(input: StepCursorInput): StepCursor {
  const byIndex = new Map(input.prior.map((row) => [row.stepIndex, row]));
  let index = Math.max(0, Math.trunc(input.startIndex));
  const replayed: string[] = [];
  const executed: string[] = [];
  return {
    runKey: input.runKey,
    get nextIndex() {
      return index;
    },
    replayed,
    executed,
    async step<T>(tool: string, args: unknown, exec: (ctx: StepContext) => Promise<T>) {
      if (!TOOL_SHAPE.test(tool)) throw new Error(`invalid step tool: ${tool}`);
      const stepIndex = index;
      const { key, argsHash } = await stepIdempotencyKey(input.runKey, stepIndex, tool, args);
      const saved = byIndex.get(stepIndex);
      if (saved && saved.idempotencyKey !== key) {
        throw new StepMismatchError(stepIndex, saved.idempotencyKey, key);
      }
      if (saved?.status === 'cancelled') throw new StepCancelledError(stepIndex);
      if (saved?.status === 'succeeded') {
        index += 1;
        replayed.push(tool);
        return saved.result as T;
      }
      if (!saved) {
        await input.ledger.begin({
          nonprofitId: input.nonprofitId,
          runKey: input.runKey,
          stepIndex,
          tool,
          argsHash,
          idempotencyKey: key,
          jobId: input.jobId,
        });
      }
      const value = await exec({ idempotencyKey: key, stepIndex });
      // JSON round trip: what a replay returns is exactly what was saved.
      const stored: unknown = JSON.parse(JSON.stringify(value ?? null));
      await input.ledger.complete(input.nonprofitId, key, stored);
      byIndex.set(stepIndex, {
        stepIndex,
        tool,
        idempotencyKey: key,
        status: 'succeeded',
        result: stored,
      });
      index += 1;
      executed.push(tool);
      return stored as T;
    },
  };
}

type MemoryRow = StepRow & BeginStep;

/** An in-memory ledger for tests. Nothing survives the test instance. */
export function createMemoryStepLedger(): StepLedger & { rows: Map<string, MemoryRow> } {
  const rows = new Map<string, MemoryRow>();
  const id = (nonprofitId: string, key: string) => `${nonprofitId}|${key}`;
  return {
    rows,
    list: (nonprofitId, runKey) =>
      Promise.resolve(
        [...rows.values()]
          .filter((r) => r.nonprofitId === nonprofitId && r.runKey === runKey)
          .map(({ stepIndex, tool, idempotencyKey, status, result }) => ({
            stepIndex,
            tool,
            idempotencyKey,
            status,
            result,
          })),
      ),
    begin: (step) => {
      const clash = [...rows.values()].find(
        (r) =>
          r.nonprofitId === step.nonprofitId &&
          r.runKey === step.runKey &&
          r.stepIndex === step.stepIndex &&
          r.idempotencyKey !== step.idempotencyKey,
      );
      if (clash) {
        return Promise.reject(
          new StepMismatchError(step.stepIndex, clash.idempotencyKey, step.idempotencyKey),
        );
      }
      const k = id(step.nonprofitId, step.idempotencyKey);
      if (!rows.has(k)) rows.set(k, { ...step, status: 'started', result: null });
      return Promise.resolve();
    },
    complete: (nonprofitId, key, result) => {
      const row = rows.get(id(nonprofitId, key));
      if (!row) return Promise.reject(new Error(`step ${key} was never started`));
      if (row.status !== 'cancelled') {
        rows.set(id(nonprofitId, key), { ...row, status: 'succeeded', result });
      }
      return Promise.resolve();
    },
    cancelFrom: (nonprofitId, runKey, fromIndex) => {
      let n = 0;
      for (const [k, row] of rows) {
        if (row.nonprofitId !== nonprofitId || row.runKey !== runKey) continue;
        if (row.stepIndex < fromIndex || row.status === 'succeeded') continue;
        rows.set(k, { ...row, status: 'cancelled' });
        n += 1;
      }
      return Promise.resolve(n);
    },
  };
}
