/**
 * Shared Phil constants that sit below both `@features/phil` and `@api`
 * so the two can reference the same canonical identifier without creating
 * a dependency cycle.
 *
 * Previously `UNIFIED_PHIL_ASSISTANT_KEY` lived in
 * `src/features/phil/runtime/philModes.ts` and was re-exported from
 * `@features/phil`. `src/api/domains/intelligence.ts` imported it from
 * the feature barrel, creating a cycle:
 *   @features/phil/index.ts
 *     -> runtime/assistantSession.ts (re-exports requestPhilResponse)
 *     -> @api (intelligenceApi)
 *     -> @features/phil (UNIFIED_PHIL_ASSISTANT_KEY)
 * Rollup emitted "reexported through a module while both modules are
 * dependencies of each other" and chunk ordering broke.
 *
 * This file is the single source of truth; `@features/phil` re-exports
 * it for backwards compatibility so existing consumers are unaffected.
 */

export const UNIFIED_PHIL_ASSISTANT_KEY = 'phil';
