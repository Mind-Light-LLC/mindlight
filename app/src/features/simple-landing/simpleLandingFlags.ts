/**
 * SIMPLIFIED_LANDING_FLOW
 *
 * Default ON: every env (local, Preview, Staging, Production) serves the
 * simple nonprofit entry homepage. The cosmic globe homepage stays in the
 * bundle, hidden not deleted.
 *
 * Opt out only with an explicit `VITE_SIMPLIFIED_LANDING_FLOW=0`. A missing
 * env must never resurrect the map-marker homepage on Preview/Staging.
 *
 * Pattern mirrors src/features/grants/grants-view/grantsFlags.ts.
 */
export function isSimplifiedLandingEnabled(): boolean {
  return import.meta.env.VITE_SIMPLIFIED_LANDING_FLOW !== '0';
}
