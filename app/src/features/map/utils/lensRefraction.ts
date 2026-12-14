/**
 * The search pill's lens: an SVG displacement map applied to the pill's
 * BACKDROP, so the basemap labels behind it stretch at the rim the way print
 * does through a slab of glass (founder direction 2026-09-14).
 *
 * Why this is gated by engine rather than by `@supports`. Only Blink renders a
 * reference filter (`url(#id)`) inside `backdrop-filter`. WebKit PARSES it
 * (`@supports` says yes) and then drops the entire backdrop-filter list at
 * paint time when it meets one, which would strip the blur from the pill on
 * every iPhone. Gecko parses it and never applies it. `navigator.userAgentData`
 * exists only in Blink (Chrome, Edge, Opera, Brave, Samsung Internet), so it is
 * a capability probe, not a user-agent string match, and it fails closed: an
 * unknown engine gets the frost, which is the pill as it was, only darker.
 */
export type DiscoveryLensMode = 'refract' | 'frost';

export const DISCOVERY_LENS_FILTER_ID = 'discovery-lens-refraction';

/**
 * Rim mask for the displacement map: black at the centre (no displacement,
 * the input text stays readable), rising to white at the edge (full stretch).
 * `preserveAspectRatio="none"` on the consuming `feImage` stretches this
 * square gradient to the pill, so the rim follows the pill's ellipse.
 */
export const DISCOVERY_LENS_RIM_MASK = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none">' +
    '<defs><radialGradient id="r" cx="50%" cy="50%" r="50%">' +
    '<stop offset="0.58" stop-color="#000"/><stop offset="1" stop-color="#fff"/>' +
    '</radialGradient></defs><rect width="100" height="100" fill="url(#r)"/></svg>',
)}`;

/**
 * Structural, because `userAgentData` is not in the DOM lib: the probe reads
 * the one optional property and nothing else about the navigator.
 */
type NavigatorLike = { userAgentData?: unknown } | null | undefined;

function liveNavigator(): NavigatorLike {
  if (typeof navigator === 'undefined') return null;
  return navigator as unknown as { userAgentData?: unknown };
}

export function resolveDiscoveryLensMode(nav: NavigatorLike = liveNavigator()): DiscoveryLensMode {
  if (!nav) return 'frost';
  const data = nav.userAgentData;
  return typeof data === 'object' && data !== null ? 'refract' : 'frost';
}
