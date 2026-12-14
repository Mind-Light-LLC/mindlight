import { createContext, useContext, useMemo, type ReactNode } from 'react';

/**
 * Host-workspace context for the mirrored Phil chat column.
 *
 * The workspace chat dock renders the SAME live PhilView on several dashboard
 * windows (grants, donors, programs, finance, verification, and the Home split).
 * The chat internals do not know which window hosts them; this context carries
 * the hosting window's ROOT mode key (e.g. 'grants') AND, when the tab id names
 * one (`grants:<id>`), the id of the record open in that window. The send path
 * forwards them to the phil Edge as the turn's `pageContext` /
 * `pageEntityId` so Phil can situate "here" / "this page" and resolve "this
 * one" to the actual record (entity deixis). The Edge sanitizes both: the key
 * against its workspace atlas, the entity id to a bounded opaque token that is
 * a POINTER only (reads stay membership-gated behind Phil's read tools).
 *
 * Default is null (the dedicated Phil tab, or any un-hosted mount): those turns
 * send neither field and stay byte-identical to before this feature.
 */

export interface PhilHostWorkspace {
  /** The hosting window's root mode key ('grants'). */
  modeKey: string;
  /** The record open in that window (`grants:<uuid>` -> `<uuid>`), or null. */
  entityId: string | null;
  /**
   * The FULL dashboard address the dock is mounted on (`donors:segments`), or
   * null when the host supplies none.
   *
   * `modeKey` answers "which window" and is the root segment. Since D1.5b
   * (2026-09-02) every workspace keeps its section in the rest of that same
   * address, so the root alone stopped being where the person is standing. The
   * send path forwards this as `pageContext`; the Edge still reduces it to the
   * root for the window sentence and now also resolves the SECTION against the
   * surface registry (`parsePageSection`), so Phil can say "you are on the
   * Segments board" instead of only "you are in Donors".
   */
  surfaceId: string | null;
}

const PhilHostWorkspaceContext = createContext<PhilHostWorkspace | null>(null);

export interface PhilHostWorkspaceProviderProps {
  /** The hosting window's root mode key ('grants'), or null for no host. */
  modeKey: string | null;
  /** The open record's id when the tab id carries one, or null. */
  entityId?: string | null;
  /** The full dashboard address (`donors:segments`), or null. */
  surfaceId?: string | null;
  children: ReactNode;
}

export function PhilHostWorkspaceProvider({
  modeKey,
  entityId = null,
  surfaceId = null,
  children,
}: PhilHostWorkspaceProviderProps) {
  const value = useMemo<PhilHostWorkspace | null>(
    () => (modeKey ? { modeKey, entityId, surfaceId } : null),
    [modeKey, entityId, surfaceId],
  );
  return (
    <PhilHostWorkspaceContext.Provider value={value}>{children}</PhilHostWorkspaceContext.Provider>
  );
}

/** The hosting window (mode key + open record id), or null outside a hosted dock. */
export function usePhilHostWorkspace(): PhilHostWorkspace | null {
  return useContext(PhilHostWorkspaceContext);
}
