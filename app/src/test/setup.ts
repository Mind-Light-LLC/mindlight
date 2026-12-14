import '@testing-library/jest-dom';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

/**
 * Node 26 ships its own `localStorage` and `sessionStorage` globals: configurable
 * accessors on `globalThis` that yield `undefined` unless the process was started
 * with `--localstorage-file`. Under vitest's jsdom environment `window` IS
 * `globalThis`, and jsdom's Storage is never installed because the key is
 * already present, so `window.localStorage` is `undefined` too. Every test that
 * touches the bare global dies on `.clear()`.
 *
 * Measured 2026-08-26 and again 2026-09-01: 23 tests across two files fail on
 * v26.5.0 and pass on the pinned v22.22.2, same commit, same node_modules. That
 * turned every `attest` on a Node 26 machine red for a machine reason, and the
 * laptop lane runs on whichever node launchd can reach, which is not always the
 * pinned one (macOS grants folder access per binary, see milo-install.mjs).
 *
 * The fix belongs here, not in every runner's environment. There is no jsdom
 * Storage to point at, so this installs a small in-memory one with the Web
 * Storage surface tests use. On Node 22 the globals are real and this is a
 * no-op.
 */
class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.has(String(key)) ? (this.map.get(String(key)) as string) : null;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(String(key));
  }
  setItem(key: string, value: string): void {
    this.map.set(String(key), String(value));
  }
}

for (const name of ['localStorage', 'sessionStorage'] as const) {
  const current = (globalThis as Record<string, unknown>)[name] as Storage | undefined;
  if (typeof current?.clear !== 'function') {
    Object.defineProperty(globalThis, name, {
      value: new MemoryStorage(),
      configurable: true,
      writable: true,
    });
  }
}

/**
 * `waitFor` carries its OWN timeout, and vitest's `testTimeout` does not govern it.
 *
 * vite.config.js raised `testTimeout` to 20s on 2026-08-18, after three merges
 * rolled back in one afternoon on three different marginal tests, with the
 * conclusion that fixing them one at a time does not converge. That reasoning is
 * correct and it is only half the fix: testing-library's async utilities default
 * to 1000ms independently, so a `waitFor` assertion still fails at one second no
 * matter how long vitest would have allowed the test to run.
 *
 * Measured 2026-08-22: `ProgramBudgetsCard > updates an existing line item` took
 * 1117ms inside a 298-file land and failed, having passed in 147ms in isolation
 * on both the trunk and the cell. It lost to the 1000ms `waitFor` default, not to
 * `testTimeout`, and there is no debounce in that path to race. It was simply the
 * test sitting nearest the line that day.
 *
 * 10s rather than 20s is deliberate: `waitFor` should give up BEFORE the test
 * does, so the failure that surfaces is testing-library's, which prints the DOM,
 * rather than vitest's generic timeout, which prints nothing useful.
 *
 * This raises a ceiling; it hides nothing. An assertion that is wrong never
 * passes at any timeout. What it stops is a green test being reported as a merge
 * failure because the machine was busy.
 */
configure({ asyncUtilTimeout: 10_000 });

// jsdom does not implement DOMMatrix, but pdfjs-dist constructs one at module
// load time (`new DOMMatrix()` in pdf.mjs). Any test that transitively imports
// a PDF-using module — e.g. GrantCard / AddGrantModal via extractGrantPdfText —
// fails to even load without this. A stub is sufficient: these tests render
// components, not PDFs.
const globalScope = globalThis as { DOMMatrix?: unknown };
if (typeof globalScope.DOMMatrix === 'undefined') {
  class DOMMatrixStub {
    a = 1;
    b = 0;
    c = 0;
    d = 1;
    e = 0;
    f = 0;
    is2D = true;
    isIdentity = true;
    multiply() {
      return this;
    }
    multiplySelf() {
      return this;
    }
    translate() {
      return this;
    }
    translateSelf() {
      return this;
    }
    scale() {
      return this;
    }
    scaleSelf() {
      return this;
    }
    rotate() {
      return this;
    }
    invertSelf() {
      return this;
    }
    transformPoint<T>(point: T): T {
      return point;
    }
  }
  globalScope.DOMMatrix = DOMMatrixStub;
}

// jsdom throws an asynchronous `Error: Not implemented: navigation (except hash changes)`
// timer whenever code triggers programmatic `anchor.click()` on `<a download>` or `blob:` URLs.
if (typeof HTMLAnchorElement !== 'undefined') {
  const originalAnchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function safeDownloadAnchorClick(this: HTMLAnchorElement) {
    if (this.hasAttribute('download') || this.href.startsWith('blob:')) {
      return;
    }
    originalAnchorClick.call(this);
  };
}

// Cleanup after each test case (e.g. clearing jsdom)
afterEach(() => {
  cleanup();
});
