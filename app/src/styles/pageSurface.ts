/**
 * One source of truth for the page surface that sits under the navbar.
 *
 * The navbar paints its own background and every page paints its own. Those were
 * separate hex literals, so they drifted: the navbar settled on vellum `#F5F5F0`
 * while the legal pages painted parchment `#F5F0E6`, leaving a visible seam
 * across the top of /privacy-policy, /terms and /disclaimer.
 *
 * Both sides now read `pageSurface(pathname)`. To add a route with its own
 * surface, add it to `ROUTE_SURFACE` once and the navbar follows automatically.
 * `pageSurface.test.ts` fails the build if a surface hex is hardcoded again.
 */

export const SURFACE = {
  /** Default marketing vellum. */
  vellum: '#F5F5F0',
  /** Warmer parchment, used by the Meet Phil page. */
  parchment: '#F5F0E6',
  /** The product-area paper. Grants, Donors, Programs, and Finances share it. */
  paper: '#FAF6EA',
} as const;

export type SurfaceName = keyof typeof SURFACE;

/** Routes that deliberately paint something other than vellum. */
const ROUTE_SURFACE: Readonly<Record<string, SurfaceName>> = {
  '/meet-phil': 'parchment',
  '/product/grants': 'paper',
  '/product/donors': 'paper',
  '/product/programs': 'paper',
  '/product/finances': 'paper',
};

export const surfaceNameFor = (pathname: string): SurfaceName =>
  ROUTE_SURFACE[pathname] ?? 'vellum';

/** The opaque surface a route paints. Use for both the navbar and the page body. */
export const pageSurface = (pathname: string): string => SURFACE[surfaceNameFor(pathname)];

/**
 * The same surface at partial opacity, for the navbar's open state where the
 * menu needs to read as translucent without shifting hue away from the page.
 */
export const pageSurfaceAlpha = (pathname: string, alpha: number): string => {
  const hex = pageSurface(pathname).replace('#', '');
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};
