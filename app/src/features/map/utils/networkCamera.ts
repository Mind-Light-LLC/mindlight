/**
 * Where to point the camera when a network opens.
 *
 * Reuses `frameOrgPoints`, which already solves the two hard parts: the
 * antimeridian arithmetic (a network spanning the date line must not frame the
 * whole globe backwards) and the `operating_scale` zoom CEILING, so a national
 * organisation never opens at street zoom over its one mapped chapter.
 */
import type { DiscoveryNonprofit } from '../types';
import { frameOrgPoints, type OrgFrame } from './frameOrgPoints';
import { membersInFeed, type NetworkIndex } from './networkLayer';

/**
 * A frame covering the hub and every member of it that the feed carries.
 *
 * The HUB is included deliberately. HDSA National is in New York and its
 * chapters run to California; framing only the members would push the
 * organisation you just clicked off screen, which reads as the map losing your
 * place. Including it also means a network whose members have not loaded yet
 * still frames something real rather than returning null.
 *
 * Returns null when nothing has coordinates, which the caller treats as "leave
 * the camera alone" rather than flying somewhere arbitrary.
 */
export function frameNetwork(
  pins: readonly DiscoveryNonprofit[],
  index: NetworkIndex,
  networkId: string,
  hub?: DiscoveryNonprofit | null,
): OrgFrame | null {
  const members = membersInFeed(pins, index, networkId);
  const framed = hub ? [hub, ...members] : members;
  if (framed.length === 0) return null;

  // frameOrgPoints reads only `pin.longitude` and `pin.latitude`, so the
  // wrapper is a shape adapter and nothing more.
  return frameOrgPoints(
    framed.map((pin) => ({ pin }) as Parameters<typeof frameOrgPoints>[0][number]),
    // No operating-scale ceiling here: the members ARE the measured footprint,
    // which frameOrgPoints itself documents as more specific than a declared
    // scale. A network with chapters in 26 states should frame those 26 states.
    {},
  );
}
