import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';

/**
 * Regression guard: client -> ApiClient -> usageTracker -> analytics -> client
 * is a real import cycle. When the browser enters the graph through @api/client
 * (which is what the app entry does), analytics.ts executes while the client
 * module is still initializing, and a module-scope read of the client binding
 * throws "Cannot access 'originalApi' before initialization". That blanked
 * every page at boot on release (2026-08-03).
 *
 * Vitest's module runner resolves the cycle in a different order than the
 * browser ESM graph, so a runtime import test stays green even on the broken
 * code (verified before writing this). The guard is therefore static: the
 * client binding must only be read lazily (inside a function or Proxy trap),
 * never at module scope.
 */
describe('analytics.ts stays cycle-safe', () => {
  it('does not read the @api/client binding at module scope', () => {
    const source = readFileSync(join(__dirname, 'analytics.ts'), 'utf8');
    // The broken shape was a top-level `const api = originalApi as any;`.
    // A lazy accessor (Proxy trap or arrow body) is the allowed shape.
    const moduleScopeRead = /^const\s+\w+\s*=\s*originalApi\b/m;
    expect(source).not.toMatch(moduleScopeRead);
  });
});
