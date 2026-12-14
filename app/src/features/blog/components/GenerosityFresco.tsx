/**
 * GenerosityFresco — hand-drawn generosity motif over a faded, sun-bleached
 * band, sitting above each blog post. Two sizes share one visual language:
 * 'band' is a thin strip for every row on the index; 'hero' is a fuller
 * scene for the individual post page, reusing the same pen-on-paper
 * illustration already established on /agent-workforce (a woman handing a
 * child a basket of fruit) so the motif isn't a one-off asset.
 *
 * The faded palette (dusty terracotta, sage, sand) is deliberately washed
 * out relative to the crisp ink/gold hero treatment elsewhere on the site,
 * closer to sun-bleached fabric or aged paper than a fresh illustration.
 */
import { HeroKindnessIllustration } from '@features/marketing';

const INK = 'rgba(43, 36, 22, 0.5)';
const GOLD = 'rgba(212, 175, 55, 0.55)';

/** A handful of coordinated faded gradients so the index reads varied, not repetitive. */
const BAND_WASHES = [
  'linear-gradient(100deg, #E7D3BC 0%, #D9C3AC 38%, #B9C4AE 72%, #C7B9A5 100%)',
  'linear-gradient(100deg, #D8C8B0 0%, #C9B49B 40%, #AEB99F 75%, #D6C4A8 100%)',
  'linear-gradient(100deg, #E2CDB5 0%, #D2B79B 35%, #B3BCA0 70%, #C2AE96 100%)',
];

export interface GenerosityFrescoProps {
  /** 'band': thin strip for an index row. 'hero': fuller scene for the post page. */
  size?: 'band' | 'hero';
  /** Cycles through BAND_WASHES so consecutive posts don't share one wash. */
  variantIndex?: number;
}

/** Thin sketch frieze for the 'band' size: sun, a meandering branch, and a small giving-hands glyph. */
function BandMotif(): JSX.Element {
  return (
    <svg
      viewBox="0 0 800 120"
      preserveAspectRatio="xMidYMid slice"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
      fill="none"
      stroke={INK}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <g stroke={GOLD} strokeWidth="1.8">
        <circle cx="706" cy="34" r="20" fill="rgba(212, 175, 55, 0.14)" />
        <path d="M706 8 L706 2" />
        <path d="M706 60 L706 66" />
        <path d="M680 34 L674 34" />
        <path d="M732 34 L738 34" />
      </g>

      <path d="M30 78 C 160 46, 280 96, 400 66 C 520 38, 620 82, 760 54" />
      <path d="M120 60 C 132 46, 150 40, 166 44 C 156 58, 138 66, 120 60 Z" strokeWidth="1.6" />
      <path d="M340 78 C 352 64, 370 58, 386 62 C 376 76, 358 84, 340 78 Z" strokeWidth="1.6" />
      <path d="M560 60 C 572 46, 590 40, 606 44 C 596 58, 578 66, 560 60 Z" strokeWidth="1.6" />

      {/* small giving-hands + basket glyph, anchoring the "generosity" idea */}
      <g transform="translate(230, 30)">
        <path d="M0 40 C 10 24, 26 16, 40 18" />
        <path d="M70 18 C 84 16, 100 24, 110 40" />
        <path d="M28 44 C 42 36, 68 36, 82 44" strokeWidth="2.2" />
        <path d="M22 44 C 24 56, 30 64, 40 68 C 54 72, 66 72, 78 68 C 88 64, 94 56, 88 44" />
        <g stroke={GOLD} strokeWidth="1.8">
          <circle cx="42" cy="40" r="7" fill="rgba(212, 175, 55, 0.2)" />
          <circle cx="55" cy="36" r="8" fill="rgba(212, 175, 55, 0.26)" />
          <circle cx="68" cy="40" r="7" fill="rgba(212, 175, 55, 0.2)" />
        </g>
      </g>
    </svg>
  );
}

export default function GenerosityFresco({
  size = 'band',
  variantIndex = 0,
}: GenerosityFrescoProps): JSX.Element {
  const wash = BAND_WASHES[variantIndex % BAND_WASHES.length];
  const isHero = size === 'hero';

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'relative',
        width: '100%',
        height: isHero ? 'clamp(180px, 26vw, 280px)' : 'clamp(56px, 7vw, 76px)',
        borderRadius: isHero ? '18px' : '14px',
        overflow: 'hidden',
        background: wash,
        boxShadow: 'inset 0 0 0 1px rgba(43, 36, 22, 0.06)',
      }}
    >
      {/* soft paper-grain wash so the gradient reads faded/sun-bleached, not flat */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(120% 140% at 15% 20%, rgba(255,252,244,0.5) 0%, rgba(255,252,244,0) 55%)',
        }}
      />

      {isHero ? (
        <div style={{ position: 'absolute', inset: 0, opacity: 0.82 }}>
          <HeroKindnessIllustration variant="motif" />
        </div>
      ) : (
        <BandMotif />
      )}
    </div>
  );
}
