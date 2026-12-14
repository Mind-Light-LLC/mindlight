/**
 * Record and case access rules, for BOTH runtimes (the web app and Phil in Deno).
 *
 * Same dual-runtime contract as packages/compliance: every relative import in
 * this package carries an explicit `.ts` extension, and nothing here imports
 * from `src/`, from `supabase/functions/`, or from any npm package. Edge
 * reaches this file by relative path; the first Edge consumer is phil, so
 * `npm run typecheck:edge` covers it through that function's graph.
 *
 * Never write an import example in a comment here: the Supabase CLI scans
 * comments for import specifiers and fails the deploy on one.
 */

export * from './src/recordAccess.ts';
export * from './src/caseAccess.ts';
