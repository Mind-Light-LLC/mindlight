/**
 * The breakpoint scale (contract rule C9, DR-009).
 *
 * Measured 2026-09-01: the dashboard shell stylesheet carried zero width
 * breakpoints, and the rest of the product invented its own at 480, 640,
 * 700, 768, 780, 860, 900, 1024, 1080, 1100 and 1920. Five steps are the
 * whole vocabulary from now on. CSS cannot read a custom property inside a
 * media query, so the numbers live here and `breakpoints.test.ts` holds the
 * shell's stylesheets to them.
 *
 *   xs  360  the narrowest phone the product must stay readable on
 *   sm  640  a large phone; the Phil capsule and sheet drop to their compact form below it
 *   md  768  the tablet floor; the operator workspace is designed from here up
 *   lg 1024  a small laptop; the rail keeps its labels on hover, columns open up
 *   xl 1280  the desktop layout everything was drawn at
 */
export const BREAKPOINTS = {
  xs: 360,
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
} as const;

export type BreakpointName = keyof typeof BREAKPOINTS;

/** `(min-width: Npx)`, for `window.matchMedia` and CSS-in-JS. */
export function mediaUp(name: BreakpointName): string {
  return `(min-width: ${BREAKPOINTS[name]}px)`;
}

/** `(max-width: N-1px)`: everything narrower than the named step. */
export function mediaBelow(name: BreakpointName): string {
  return `(max-width: ${BREAKPOINTS[name] - 1}px)`;
}

/** Every pixel value a width media query in the shell may use. */
export const BREAKPOINT_PIXELS: readonly number[] = [
  ...Object.values(BREAKPOINTS),
  ...Object.values(BREAKPOINTS).map((n) => n - 1),
];
