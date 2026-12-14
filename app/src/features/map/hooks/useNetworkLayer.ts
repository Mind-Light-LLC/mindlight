/**
 * Which network is open, the index that answers membership questions, and the
 * camera move that makes opening one legible.
 *
 * Split out of `useDiscoveryMapModel` rather than inlined there: the model was
 * already at the effective-line ceiling, and the lint ratchet caught the
 * addition (295 -> 312) rather than letting the file drift over. That is the
 * gate doing its job, and the honest response was to extract by concern instead
 * of raising the number.
 *
 * It is a coherent unit on its own terms too. Everything here is about
 * BELONGING: which organisations are members of which network, which network
 * the viewer has opened, and where to look when one opens. None of it is about
 * causes, search, or the viewport, which is what the rest of the model owns.
 *
 * The suppression itself lives in `../utils/networkLayer` and the framing in
 * `../utils/networkCamera`, both pure and both tested without React.
 */
import { useCallback, useMemo, useState } from 'react';
import type { DiscoveryNonprofit } from '../types';
import { frameNetwork } from '../utils/networkCamera';
import {
  buildNetworkIndex,
  EMPTY_NETWORK_INDEX,
  orgIdOf,
  type NetworkEdge,
  type NetworkIndex,
} from '../utils/networkLayer';

export interface NetworkLayerState {
  /** Membership, indexed both ways. Empty when the corpus has no networks. */
  index: NetworkIndex;
  /** The network the viewer has opened, or null for the discovery layer. */
  openNetworkId: string | null;
  openNetwork: (networkId: string) => void;
  closeNetwork: () => void;
  /** The open hub's name, or null when none is open or the feed lacks it. */
  openName: string | null;
  /** How many members the open network has. 0 when none is open. */
  openCount: number;
}

export interface UseNetworkLayerOptions {
  edges?: readonly NetworkEdge[];
  /**
   * The UNFILTERED feed. A network's footprint is a property of the network,
   * not of whatever the sidebar filters happen to be set to, so framing reads
   * every organisation rather than only the visible ones.
   */
  pins?: readonly DiscoveryNonprofit[];
  /**
   * Cleared when a network opens: the pin that was clicked is the hub, and
   * leaving it selected would strand the parent's profile sheet open over a map
   * that has just changed to show its members.
   */
  setSelectedId?: (id: string | null) => void;
  flyToCoords?: (center: [number, number], zoom: number) => void;
}

export function useNetworkLayer(options: UseNetworkLayerOptions = {}): NetworkLayerState {
  const { edges, pins, setSelectedId, flyToCoords } = options;
  const [openNetworkId, setOpenNetworkId] = useState<string | null>(null);

  const index = useMemo(
    () => (edges?.length ? buildNetworkIndex(edges) : EMPTY_NETWORK_INDEX),
    [edges],
  );

  const openNetwork = useCallback(
    (networkId: string) => {
      setOpenNetworkId(networkId);
      setSelectedId?.(null);

      // Frame the hub together with its members. A null frame means nothing had
      // coordinates, and the camera is deliberately left where it was rather
      // than flown somewhere arbitrary.
      const hub = pins?.find((pin) => orgIdOf(pin) === networkId) ?? null;
      const frame = pins ? frameNetwork(pins, index, networkId, hub) : null;
      if (frame && flyToCoords) flyToCoords(frame.center, frame.zoom);
    },
    [pins, index, setSelectedId, flyToCoords],
  );

  /**
   * Closing returns to the discovery layer and leaves the camera alone.
   *
   * Deliberate: the viewer panned and zoomed while the network was open, and
   * yanking them back to wherever they were before would discard that. The hub
   * pin is visible at every zoom, so nothing is lost by staying put.
   */
  const closeNetwork = useCallback(() => setOpenNetworkId(null), []);

  // Derived here rather than in the shell: the exit bar needs the hub's name
  // and size, and this hook already holds both the index and the feed. Deriving
  // it at the call site pushed DiscoveryMapShell past the 400-line hard cap.
  const openName = useMemo(() => {
    if (!openNetworkId || !pins) return null;
    return pins.find((pin) => orgIdOf(pin) === openNetworkId)?.name ?? null;
  }, [openNetworkId, pins]);

  const openCount = openNetworkId ? (index.membersOf.get(openNetworkId)?.length ?? 0) : 0;

  return useMemo(
    () => ({ index, openNetworkId, openNetwork, closeNetwork, openName, openCount }),
    [index, openNetworkId, openNetwork, closeNetwork, openName, openCount],
  );
}
