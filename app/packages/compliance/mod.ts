/**
 * The compliance obligation engine, for BOTH runtimes.
 *
 * This package exists because the engine has two callers that cannot share
 * code any other way. The web app compiles `src/` through Vite; Phil runs in
 * Deno under `supabase/functions/`, and Deno cannot reach `src/` at all. Until
 * this package, the only ways to give Phil the rules were to copy them or to
 * leave him unable to answer a compliance question, and the repo already
 * records what copying costs: the LAM validators drifted to three different
 * lengths under a comment that said "should mirror".
 *
 * WHAT MAKES IT DUAL-RUNTIME, and it is only one rule: every relative import
 * inside this package carries an explicit `.ts` extension. Deno requires that;
 * TypeScript accepts it under `moduleResolution: bundler` with
 * `allowImportingTsExtensions`. Nothing else here is special, and nothing here
 * may import from `src/`, from `supabase/functions/`, or from any npm package,
 * because a dependency either runtime lacks turns this back into two copies.
 *
 * Web imports `@mindlight/compliance` (tsconfig paths + vite alias):
 *
 *   import { evaluateFiling, summarize } from '@mindlight/compliance';
 *
 * Edge imports this file by relative path with its extension, the same way it
 * imports everything else in `_shared`, climbing from the importing file to
 * the repo root and down into packages/compliance/mod.ts. See
 * `_shared/world-model/registry/complianceSources.ts` for a live example.
 *
 * Never write that import as a quoted example in a comment HERE. The Supabase
 * CLI scans comments for import specifiers and resolves them from this file,
 * so an example path written for a caller climbs above the repo root, and the
 * CLI refuses it as an invalid argument,
 * failing the deploy of every function that reaches this package. That is
 * what failed phil, phil-ops, phil-memory-consolidation and
 * phil-replay-corpus on every land from 2026-09-24 to 2026-10-04.
 * `npm run edge:imports` now fails on it.
 *
 * Tests run under the web toolchain only, `npx vitest run packages/compliance`,
 * 91 of them. The engine has no runtime branches, so one execution proves both.
 */

export * from './src/index.ts';
