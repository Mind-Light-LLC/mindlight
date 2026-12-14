import type { CSSProperties } from 'react';
import {
  DITHER_CELL,
  DITHER_DOT_LAYER,
  GRAIN_NOISE_DATA_URI,
  TEXTURE_OPACITY,
  type GrainTexture,
} from './grainLayers';

/**
 * An inert texture layer to lay over a coloured surface.
 *
 * Absolutely positioned and `pointer-events: none`, so it never intercepts a
 * click, and `aria-hidden`, because a texture is not content. The parent must
 * establish a containing block (`position: relative` or better) and usually
 * wants `overflow: hidden` if it has a radius.
 *
 * `dither` tints its dots from `currentColor`, so `light` decides whether they
 * go dark on a pale surface or light on a dark one. `grain` is fractal noise
 * and reads the same either way.
 */
export interface GrainOverlayProps {
  texture?: GrainTexture;
  /** True when the surface underneath is light, so dither dots go dark. */
  light?: boolean;
  radius?: string;
  /** Override the default strength; useful on a surface that is already busy. */
  opacity?: number;
  'data-testid'?: string;
}

export function GrainOverlay({
  texture = 'grain',
  light = false,
  radius,
  opacity,
  'data-testid': testId,
}: GrainOverlayProps): JSX.Element {
  const base: CSSProperties = {
    position: 'absolute',
    inset: 0,
    pointerEvents: 'none',
    opacity: opacity ?? TEXTURE_OPACITY[texture],
    borderRadius: radius,
  };

  const style: CSSProperties =
    texture === 'grain'
      ? { ...base, backgroundImage: GRAIN_NOISE_DATA_URI }
      : {
          ...base,
          backgroundImage: DITHER_DOT_LAYER,
          backgroundSize: DITHER_CELL,
          color: light ? 'rgba(0,0,0,0.56)' : 'rgba(255,255,255,0.56)',
        };

  return <span aria-hidden="true" data-testid={testId ?? `grain-${texture}`} style={style} />;
}
