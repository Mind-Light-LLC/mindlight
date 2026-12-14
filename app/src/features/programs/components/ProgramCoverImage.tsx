/**
 * Shared program cover render. Surfaces `nonprofit_programs.cover_image_url`,
 * which the wizard already uploads but no surface has ever displayed, in both the
 * directory `ProgramCard` (`variant="card"`) and the per-program workspace hero
 * (`variant="hero"`).
 *
 * When a usable URL is present it renders an `<img>` with `objectFit: cover`. When
 * the URL is absent, malformed, or fails to load, it renders the program's
 * visual identity (see `programVisualIdentity`): a type-specific glyph centered
 * on the program's own brand ramp, honoring an explicit `color` when present.
 *
 * Pure and defensive: never throws on a missing or malformed URL or an unknown
 * category, and never shows a broken-image icon (an `onError` swaps to the glyph
 * fallback). The band height is fixed per variant so there is no layout shift
 * between the image and fallback states.
 */
import { useState, type CSSProperties } from 'react';
import { resolveProgramVisualIdentity } from './programVisualIdentity';
import { useResolvedCoverUrl } from './useResolvedCoverUrl';

export type ProgramCoverVariant = 'card' | 'hero';

export interface ProgramCoverImageProps {
  coverImageUrl?: string | null;
  category?: string | null;
  /** The wizard "Other" free-text value; feeds glyph inference. */
  categoryOther?: string | null;
  /** Program brand color: a CSS gradient string, a bare hex, or junk. */
  color?: string | null;
  /** An explicit glyph the org picked (`programIconCatalog` id). */
  iconId?: string | null;
  /** Program name: image alt text, and the stable key for the brand ramp. */
  name?: string | null;
  /** Stable ramp key for programs with no usable name. */
  programId?: string | null;
  variant?: ProgramCoverVariant;
  /**
   * Paint the ramp without the glyph. For a caller that draws its own mark over
   * this — the composer's `CoverField` does, at hero size and honouring the
   * org's override — so the cover carries ONE centred glyph rather than a big
   * one laid over the small one this would otherwise contribute.
   */
  hideGlyph?: boolean;
  /** Legacy accent floor; superseded by the per-program brand ramp. */
  accentHex?: string;
  className?: string;
  style?: CSSProperties;
  'data-testid'?: string;
}

const BAND_HEIGHT: Record<ProgramCoverVariant, number> = {
  card: 132,
  hero: 168,
};

const GLYPH_SIZE: Record<ProgramCoverVariant, number> = {
  card: 34,
  hero: 46,
};

/** Trim and validate a candidate image URL; null on anything not http(s)/data/blob. */
function usableImageUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const url = raw.trim();
  if (!url) return null;
  if (/^(https?:)?\/\//i.test(url) || /^(data|blob):/i.test(url)) return url;
  return null;
}

export function ProgramCoverImage({
  coverImageUrl,
  category,
  categoryOther,
  color,
  iconId,
  name,
  programId,
  variant = 'card',
  hideGlyph = false,
  className,
  style,
  'data-testid': testId = 'program-cover-image',
}: ProgramCoverImageProps) {
  const [imgFailed, setImgFailed] = useState(false);
  // The bucket is private, so the stored URL has to be signed before an <img>
  // can fetch it. Without this every uploaded cover fell through to the ramp.
  const url = usableImageUrl(useResolvedCoverUrl(coverImageUrl));
  const showImage = url !== null && !imgFailed;

  const height = BAND_HEIGHT[variant];
  const { Icon, background } = resolveProgramVisualIdentity({
    programId,
    name,
    iconId,
    category,
    categoryOther,
    color,
  });

  const frame: CSSProperties = {
    position: 'relative',
    width: '100%',
    height,
    overflow: 'hidden',
    background: 'var(--ml-color-surface-muted, #f1efe9)',
    ...style,
  };

  if (showImage) {
    return (
      <div className={className} style={frame} data-testid={testId} data-cover-state="image">
        <img
          src={url}
          alt={typeof name === 'string' && name.trim() ? `${name} cover` : 'Program cover'}
          onError={() => setImgFailed(true)}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      </div>
    );
  }

  return (
    <div
      className={className}
      style={{
        ...frame,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background,
      }}
      data-testid={testId}
      data-cover-state="fallback"
    >
      {hideGlyph ? null : (
        <Icon size={GLYPH_SIZE[variant]} color="rgba(255, 255, 255, 0.92)" aria-hidden />
      )}
    </div>
  );
}
