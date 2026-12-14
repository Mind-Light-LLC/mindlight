import { DiscoveryMapCanvas } from './DiscoveryMapCanvas';
import type { DiscoveryMapModel } from '../hooks/useDiscoveryMapModel';
import type { DiscoveryNonprofit } from '../types';

interface DiscoveryMapBackdropProps {
  /** Fixed bundled global nonprofits — same pins every homepage load. */
  heroNonprofits: DiscoveryNonprofit[];
  model?: DiscoveryMapModel;
  targetZoom?: number;
  /** Slowly rotate the globe (defaults to true — this component is hero-only). */
  spin?: boolean;
  /** Degrees per second for the rotation. */
  spinSpeed?: number;
  /** Exposes a callback when Mapbox canvas finishes load. */
  onGlobeReady?: () => void;
}

export function DiscoveryMapBackdrop({
  heroNonprofits,
  model,
  targetZoom,
  spin = true,
  spinSpeed,
  onGlobeReady,
}: DiscoveryMapBackdropProps) {
  const selectedId = model?.selectedId ?? null;
  const onSelect = model?.setSelectedId ?? (() => undefined);
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0 }}>
      {/*
       * Homepage backdrop is a passive hero stage — gestures, sync marker
       * mounts, and the wonder-zoom 1.55 starting framing all key off
       * `gesturesEnabled={false}`. Pin data comes from the bundled hero
       * manifest only (never the progressive feed).
       */}
      <DiscoveryMapCanvas
        nonprofits={heroNonprofits}
        selectedId={selectedId}
        onSelect={onSelect}
        blurred={false}
        presentation="hero"
        gesturesEnabled={false}
        targetZoom={targetZoom}
        revealMarkersOnLoad={false}
        spin={spin}
        spinSpeed={spinSpeed}
        densityTier="global"
        markerLayoutMode="fixed-geographic"
        onGlobeReady={onGlobeReady}
      />
    </div>
  );
}
