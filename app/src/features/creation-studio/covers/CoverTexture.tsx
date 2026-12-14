import { GrainOverlay } from '@components/ui/grain';
import type { CoverTexture as CoverTextureKind } from './grainCovers';

/**
 * The texture layer over generated cover art.
 *
 * A thin alias for the shared `GrainOverlay` now. It stays because two surfaces
 * have to paint the texture identically — the composer's cover control and the
 * record card — and naming that obligation in the creation kit is worth a file.
 * If the card skipped it, the preview would promise a texture the created
 * record did not have.
 */
export interface CoverTextureProps {
  texture: CoverTextureKind;
  /** True when the art underneath is light, so the dots go dark. */
  light?: boolean;
  radius?: string;
}

export function CoverTexture({ texture, light = false, radius }: CoverTextureProps): JSX.Element {
  return (
    <GrainOverlay
      texture={texture}
      light={light}
      radius={radius}
      data-testid={`cover-texture-${texture}`}
    />
  );
}
