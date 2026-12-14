/**
 * Dual-runtime test shim for packages/access (runs under both Vitest and Deno.test).
 * Zero external dependencies, no `any`, no em dashes.
 */

type TestFn = () => void | Promise<void>;

export interface TestIt {
  (name: string, fn: TestFn): void;
  each: <T>(cases: readonly T[]) => (label: string, fn: (item: T) => void | Promise<void>) => void;
}

export interface TestMatchers<T> {
  toBe(expected: T): void;
  toEqual(expected: unknown): void;
  toContain(item: unknown): void;
  toHaveLength(len: number): void;
}

interface GlobalTestHooks {
  Deno?: { test: (name: string, fn: TestFn) => void };
  describe?: (suite: string, fn: () => void) => void;
  it?: TestIt;
  expect?: <T>(actual: T) => TestMatchers<T>;
}

const g = globalThis as unknown as GlobalTestHooks;
const suiteStack: string[] = [];

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, idx) => deepEqual(item, b[idx]));
  }
  const ak = Object.keys(a as Record<string, unknown>);
  const bk = Object.keys(b as Record<string, unknown>);
  if (ak.length !== bk.length) return false;
  return ak.every((k) =>
    deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
  );
}

export const describe = (suite: string, fn: () => void): void => {
  if (typeof g.describe === 'function') {
    g.describe(suite, fn);
    return;
  }
  suiteStack.push(suite);
  try {
    fn();
  } finally {
    suiteStack.pop();
  }
};

function runIt(name: string, fn: TestFn): void {
  if (typeof g.it === 'function') {
    g.it(name, fn);
    return;
  }
  const prefix = suiteStack.length > 0 ? `${suiteStack.join(' > ')} > ` : '';
  if (g.Deno?.test) {
    g.Deno.test(`${prefix}${name}`, fn);
    return;
  }
  void fn();
}

export const it: TestIt = Object.assign(runIt, {
  each:
    <T>(cases: readonly T[]) =>
    (label: string, fn: (item: T) => void | Promise<void>): void => {
      if (g.it && typeof g.it.each === 'function') {
        g.it.each(cases)(label, fn);
        return;
      }
      for (const item of cases) {
        runIt(label.replace('%s', String(item)), () => fn(item));
      }
    },
});

export function expect<T>(actual: T): TestMatchers<T> {
  if (typeof g.expect === 'function') {
    return g.expect(actual);
  }
  return {
    toBe(expected: T): void {
      if (!Object.is(actual, expected)) {
        throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
      }
    },
    toEqual(expected: unknown): void {
      if (!deepEqual(actual, expected)) {
        throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
      }
    },
    toContain(item: unknown): void {
      if (typeof actual === 'string' && typeof item === 'string') {
        if (!actual.includes(item)) throw new Error(`Expected "${actual}" to contain "${item}"`);
        return;
      }
      if (Array.isArray(actual) && actual.some((entry) => deepEqual(entry, item))) return;
      throw new Error(`Expected ${JSON.stringify(actual)} to contain ${JSON.stringify(item)}`);
    },
    toHaveLength(len: number): void {
      const length = (actual as unknown as { length?: number })?.length;
      if (length !== len) throw new Error(`Expected length ${len}, got ${String(length)}`);
    },
  };
}
