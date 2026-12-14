/**
 * Generated cover art for the creation sheets: wide mesh gradients under a
 * dither or grain texture.
 *
 * WHY THIS EXISTS. The cover was one flat accent block with an "Add a photo"
 * button. A nonprofit creating its first program has no photograph to hand, so
 * every record it made looked identical, and the composer showed the workspace
 * accent while the card showed a name-hashed brand ramp: the same cover in two
 * colours, side by side on one screen.
 *
 * THE LOOK. Hero-gradient / dither-gradient art: colour pools wide enough to
 * bleed to every edge and into each other, so there is no visible pool
 * boundary, over a saturated base sweep. Pools resolve at 70-95% rather than
 * the 50% that reads as three separate blobs on a slab. Texture sits on top as
 * a render layer: `dither` is a halftone dot grid, `grain` is fractal noise.
 *
 * Each cover is a SINGLE CSS background string, which matters. `color` on
 * `nonprofit_programs` already accepts a gradient verbatim
 * (`programVisualIdentity` passes anything matching a gradient function
 * straight through), so choosing one writes to a live column every existing
 * renderer already honours. No migration, and the card shows exactly what the
 * composer showed. The texture is NOT baked into the stored string, so the
 * stored value stays a plain gradient older surfaces can read.
 *
 * PURE TS: strings and arrays only.
 */

// The texture layers moved to `@components/ui/grain`: grain is a surface
// treatment, not a creation concern, and the design-partner strip above the
// public nav wears the same one. Re-exported here so every existing importer of
// this module keeps working.
export type { GrainTexture as CoverTexture } from '@components/ui/grain';
export {
  DITHER_CELL,
  DITHER_DOT_LAYER,
  GRAIN_NOISE_DATA_URI,
  TEXTURE_OPACITY,
} from '@components/ui/grain';

import type { GrainTexture as CoverTexture } from '@components/ui/grain';

export interface GrainCover {
  id: string;
  label: string;
  /** A full CSS `background` value: wide mesh over a base sweep. */
  background: string;
  texture: CoverTexture;
  /** True when the art is light enough that overlaid text must go dark. */
  light?: boolean;
}

/**
 * One wide mesh. Four pools, each resolving past 70%, so every pool reaches the
 * frame edge and overlaps its neighbours. That overlap is the whole look: pools
 * that resolve early read as blobs on a slab, which is what the first pass got
 * wrong.
 */
function mesh(
  pools: Array<[x: string, y: string, color: string, reach: string]>,
  baseFrom: string,
  baseTo: string,
  angle = '135deg',
): string {
  const layers = pools.map(
    ([x, y, color, reach]) => `radial-gradient(at ${x} ${y}, ${color} 0px, transparent ${reach})`,
  );
  layers.push(`linear-gradient(${angle}, ${baseFrom}, ${baseTo})`);
  return layers.join(', ');
}

/**
 * The offered set, led by the prism family: light, luminous, multi-hue art
 * that reads as optimistic rather than corporate. Two dither entries carry the
 * range, one light and one dark, so an org that wants a heavier face has one.
 *
 * Light on purpose. These are the record's face on a public page, and eight
 * muted variants of the workspace accent would leave every nonprofit looking
 * like every other one.
 */
export const GRAIN_COVERS: readonly GrainCover[] = [
  {
    id: 'prism',
    label: 'Prism',
    texture: 'grain',
    light: true,
    background: mesh(
      [
        ['85%', '10%', '#38bdf8', '90%'],
        ['10%', '45%', '#fde047', '75%'],
        ['30%', '95%', '#f472b6', '85%'],
        ['70%', '75%', '#c084fc', '80%'],
      ],
      '#60a5fa',
      '#f9a8d4',
    ),
  },
  {
    id: 'prism-dawn',
    label: 'Dawn',
    texture: 'grain',
    light: true,
    background: mesh(
      [
        ['12%', '12%', '#fed7aa', '88%'],
        ['88%', '25%', '#fda4af', '82%'],
        ['55%', '95%', '#ddd6fe', '85%'],
        ['20%', '70%', '#fef08a', '75%'],
      ],
      '#fecdd3',
      '#e9d5ff',
    ),
  },
  {
    id: 'prism-tide',
    label: 'Tide',
    texture: 'grain',
    light: true,
    background: mesh(
      [
        ['18%', '18%', '#a5f3fc', '88%'],
        ['82%', '35%', '#bfdbfe', '85%'],
        ['48%', '98%', '#c7d2fe', '85%'],
        ['95%', '85%', '#99f6e4', '72%'],
      ],
      '#7dd3fc',
      '#c4b5fd',
    ),
  },
  {
    id: 'prism-meadow',
    label: 'Meadow',
    texture: 'grain',
    light: true,
    background: mesh(
      [
        ['15%', '20%', '#86efac', '88%'],
        ['85%', '20%', '#a5f3fc', '82%'],
        ['45%', '98%', '#fde68a', '80%'],
        ['75%', '80%', '#5eead4', '75%'],
      ],
      '#6ee7b7',
      '#bae6fd',
    ),
  },
  {
    id: 'prism-ember',
    label: 'Ember',
    texture: 'grain',
    light: true,
    background: mesh(
      [
        ['15%', '15%', '#fcd34d', '88%'],
        ['85%', '30%', '#fb7185', '85%'],
        ['50%', '100%', '#fbcfe8', '82%'],
        ['0%', '80%', '#fdba74', '75%'],
      ],
      '#fb923c',
      '#fecdd3',
    ),
  },
  {
    id: 'prism-bloom',
    label: 'Bloom',
    texture: 'grain',
    light: true,
    background: mesh(
      [
        ['50%', '105%', '#ffffff', '80%'],
        ['50%', '45%', '#f472b6', '88%'],
        ['12%', '5%', '#c084fc', '78%'],
        ['90%', '10%', '#fda4af', '75%'],
      ],
      '#ec4899',
      '#fce7f3',
      '180deg',
    ),
  },
  {
    id: 'dither-mist',
    label: 'Mist',
    texture: 'dither',
    light: true,
    background: mesh(
      [
        ['25%', '85%', '#f0abfc', '85%'],
        ['80%', '70%', '#c4b5fd', '80%'],
        ['50%', '0%', '#ffffff', '75%'],
        ['0%', '40%', '#bfdbfe', '72%'],
      ],
      '#f5f3ff',
      '#fbcfe8',
      '180deg',
    ),
  },
  {
    id: 'dither-dusk',
    label: 'Dusk',
    texture: 'dither',
    background: mesh(
      [
        ['10%', '15%', '#f59e0b', '80%'],
        ['45%', '30%', '#e11d48', '78%'],
        ['75%', '22%', '#818cf8', '78%'],
        ['95%', '65%', '#22d3ee', '70%'],
      ],
      '#2a1f3d',
      '#0a0612',
      '120deg',
    ),
  },
];

/** Look a stored background string back up in the offered set. */
export function findGrainCover(background: string | null | undefined): GrainCover | null {
  if (typeof background !== 'string' || background.trim() === '') return null;
  const needle = background.trim();
  return GRAIN_COVERS.find((cover) => cover.background === needle) ?? null;
}

/**
 * True when a stored `color` is a full CSS gradient rather than a bare hex, so
 * a caller can tell "somebody picked cover art" from "somebody picked a swatch"
 * without a lookup.
 */
export function isGradientCover(color: string | null | undefined): boolean {
  return typeof color === 'string' && /^(linear|radial|conic)-gradient\(.+\)$/i.test(color.trim());
}
