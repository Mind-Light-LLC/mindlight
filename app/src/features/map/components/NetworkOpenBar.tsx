import { X } from 'lucide-react';
import styles from '../DiscoveryMap.module.css';

interface NetworkOpenBarProps {
  /**
   * The whole network state rather than three loose props.
   *
   * The component owning its own "am I needed" question is what lets the shell
   * mount it unconditionally in one line. Deriving the name and count at the
   * call site instead pushed DiscoveryMapShell past the 400-line hard cap, and
   * the modularity gate was right to refuse it.
   */
  network: {
    openNetworkId: string | null;
    openName: string | null;
    openCount: number;
    closeNetwork: () => void;
  };
}

/**
 * The way out of an open network.
 *
 * Without this a viewer can open HDSA and have no visible route back except a
 * page reload: the map silently changes what it is showing, and nothing on
 * screen says why or offers an exit. That is a trap, and it is the reason this
 * shipped before any chapter rows were seeded rather than after.
 *
 * It does two jobs at once, deliberately. It NAMES the state, because a map
 * that has quietly stopped showing most organisations owes the viewer an
 * explanation, and it OFFERS the exit in the same control, so the explanation
 * and the remedy are never in two places.
 *
 * Renders nothing when no network is open, so the ordinary map is unchanged.
 * Follows the chrome rules: `discoveryGlassPanel` plus `discoveryGlassPill`,
 * no parallel token set, Manrope via the shared class.
 */
export function NetworkOpenBar({ network }: NetworkOpenBarProps) {
  const { openNetworkId, openName, openCount, closeNetwork } = network;
  if (!openNetworkId) return null;

  const name = openName?.trim() || 'this network';
  const places = openCount === 1 ? '1 location' : `${openCount} locations`;

  return (
    <div
      className={`${styles.networkOpenBar} discoveryGlassPanel discoveryGlassPill`}
      role="status"
      // Announced politely rather than assertively: the viewer caused this by
      // clicking, so it is confirmation, not an interruption.
      aria-live="polite"
    >
      <span className={styles.networkOpenLabel}>
        {name}
        <span className={styles.networkOpenCount}>{places}</span>
      </span>
      <button
        type="button"
        className={styles.networkOpenClose}
        onClick={closeNetwork}
        aria-label={`Close ${name} and return to the full map`}
      >
        <X size={14} aria-hidden="true" />
        <span>Close</span>
      </button>
    </div>
  );
}
