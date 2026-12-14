/**
 * The network layer: one pin for a multi-chapter organisation, until you open it.
 *
 * **What the map could not do before this.** `mapItemType` discriminates KINDS of
 * pin (`nonprofit_hq`, `event`, `campaign`) and each kind has a boolean toggle.
 * That is a category filter on one flat plane: every pin that passes renders at
 * once. Supercluster then groups pins that are near each other. Neither
 * expresses belonging, so HDSA's 26 chapters would appear as 26 unrelated
 * organisations, two of them merging only if they happened to share a metro.
 *
 * Depth is the missing idea, and it is one piece of state: which network is
 * open. Closed, a network is its hub pin and nothing else. Open, it is its
 * members and the camera that frames them.
 *
 * **Why suppression rather than clustering.** A cluster coin is a claim about
 * geography and dissolves as you zoom in. A network is true at every zoom: HDSA
 * Greater Los Angeles belongs to HDSA whether you are looking at the country or
 * at Wilshire Boulevard. So members are withheld by membership, not by distance,
 * and zoom never reveals them. Only opening the network does.
 *
 * Everything here is pure. The map, the camera, and the fetch live elsewhere.
 */
import type { DiscoveryNonprofit } from '../types';

/** One parent/child edge, as the client needs it. Mirrors nonprofit_network_members. */
export interface NetworkEdge {
  parentNonprofitId: string;
  childNonprofitId: string;
  memberRole: string;
}

/**
 * Membership resolved for lookup in both directions.
 *
 * Built once per feed rather than per pin: the discovery filter runs over every
 * organisation on every keystroke, and a linear scan of the edge list inside it
 * would be quadratic on a corpus that is meant to grow to thousands.
 */
export interface NetworkIndex {
  /** child id -> its parent's id. A member has at most one, enforced in the database. */
  parentOf: ReadonlyMap<string, string>;
  /** parent id -> its members' ids, insertion-ordered. */
  membersOf: ReadonlyMap<string, readonly string[]>;
}

export const EMPTY_NETWORK_INDEX: NetworkIndex = {
  parentOf: new Map(),
  membersOf: new Map(),
};

/**
 * Index the edges.
 *
 * A self-edge is dropped rather than trusted. The database refuses to store one
 * (`nonprofit_network_members_no_self`), but this index is also built from API
 * responses and a self-edge here would hide a hub underneath itself, which
 * presents as an organisation vanishing from the map with no error anywhere.
 * The cheap check is worth more than the assumption that the writer was honest.
 *
 * A second parent for the same child is likewise dropped, keeping the first.
 * The database enforces one active parent; this keeps the client's answer
 * deterministic if that ever changes, rather than depending on iteration order.
 */
export function buildNetworkIndex(edges: readonly NetworkEdge[]): NetworkIndex {
  const parentOf = new Map<string, string>();
  const membersOf = new Map<string, string[]>();

  for (const edge of edges) {
    const parent = edge?.parentNonprofitId;
    const child = edge?.childNonprofitId;
    if (!parent || !child || parent === child) continue;
    if (parentOf.has(child)) continue;

    parentOf.set(child, parent);
    const existing = membersOf.get(parent);
    if (existing) existing.push(child);
    else membersOf.set(parent, [child]);
  }

  return { parentOf, membersOf };
}

/** How many members a hub has, for the badge. 0 when it is not a hub. */
export function memberCount(index: NetworkIndex, nonprofitId: string | null | undefined): number {
  if (!nonprofitId) return 0;
  return index.membersOf.get(nonprofitId)?.length ?? 0;
}

/** True when this organisation is a hub with members to reveal. */
export function isNetworkHub(index: NetworkIndex, nonprofitId: string | null | undefined): boolean {
  return memberCount(index, nonprofitId) > 0;
}

/**
 * The organisation id a pin represents.
 *
 * Pins carry a namespaced id (`hq:`, `loc:`, `evt:`) on the workspace map and a
 * projection-row id on the public one, so neither is the organisation. The
 * organisation is `profileRouteNonprofitId`, which every pin builder sets
 * precisely so a click can resolve to a profile. Falling back to `id` keeps
 * the legacy feed working, where the pin id IS the organisation id.
 */
export function orgIdOf(pin: DiscoveryNonprofit): string | null {
  const routed = (pin as { profileRouteNonprofitId?: unknown }).profileRouteNonprofitId;
  if (typeof routed === 'string' && routed) return routed;
  return typeof pin.id === 'string' && pin.id ? pin.id : null;
}

export interface NetworkVisibilityInput {
  index: NetworkIndex;
  /** The network the viewer has opened, or null for the discovery layer. */
  openNetworkId: string | null;
}

/**
 * Should this pin render, given which network is open?
 *
 * Three cases, and the third is the one that is easy to get wrong:
 *
 *  - **Not a member of anything.** Always visible. An ordinary organisation is
 *    not affected by somebody else's network being open.
 *  - **A member, no network open.** Hidden. This is the suppression: without it
 *    HDSA is 27 near-identical pins and the map is worse for having the data.
 *  - **A member, some network open.** Visible only if it belongs to THAT
 *    network. Opening HDSA must not reveal the Red Cross's chapters, and a
 *    naive "show all members when any network is open" does exactly that.
 *
 * A hub is always visible, open or closed, so the way back up is never lost.
 */
export function isPinVisibleInNetworkLayer(
  pin: DiscoveryNonprofit,
  { index, openNetworkId }: NetworkVisibilityInput,
): boolean {
  const orgId = orgIdOf(pin);
  if (!orgId) return true;

  const parent = index.parentOf.get(orgId);
  if (!parent) return true;
  return parent === openNetworkId;
}

/**
 * The feed, with members of unopened networks withheld.
 *
 * Returns the input array unchanged when there is nothing to suppress, so the
 * common case (no networks in the corpus at all) costs one map lookup and
 * allocates nothing. The map model memoizes on identity, so returning a fresh
 * array every render would invalidate every downstream memo for no reason.
 */
export function applyNetworkLayer<T extends DiscoveryNonprofit>(
  pins: T[],
  input: NetworkVisibilityInput,
): T[] {
  if (input.index.parentOf.size === 0) return pins;
  const visible = pins.filter((pin) => isPinVisibleInNetworkLayer(pin, input));
  return visible.length === pins.length ? pins : visible;
}

/**
 * The member pins of an open network, in feed order.
 *
 * Used by the camera: framing the network needs the members' coordinates, and
 * asking the feed is cheaper and more honest than storing them on the edge,
 * where they would go stale the moment an organisation was re-geocoded.
 */
export function membersInFeed<T extends DiscoveryNonprofit>(
  pins: readonly T[],
  index: NetworkIndex,
  networkId: string | null,
): T[] {
  if (!networkId) return [];
  const ids = index.membersOf.get(networkId);
  if (!ids || ids.length === 0) return [];
  const wanted = new Set(ids);
  return pins.filter((pin) => {
    const orgId = orgIdOf(pin);
    return orgId !== null && wanted.has(orgId);
  });
}
