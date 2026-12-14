import { useState } from 'react';

/* ═══════════════════════════════════════════════════════════════════════════
   ORG LOGO

   An org logo that degrades to its monogram when the image does not load.

   Why this exists. Almost every `logo_url` on prod is a THIRD-PARTY URL, not
   one of ours: enrichment at signup copies the org's own website asset (a
   WordPress upload, a CDN path) and stores the link. 46 of the 69 orgs on prod
   are hotlinked that way against 1 served from our `nonprofit-logos` bucket, so
   the logo on our map, our public profiles and the workspace rail renders only
   as long as somebody else's site stays up and keeps that exact path.

   It does not. On 2026-08-13 All Peoples Community Center's site was fully
   offline and their workspace showed a broken tile; five other orgs were dead
   at the same moment on 403 (hotlink protection) and 404 (the file moved).

   Every one of those callers already had a monogram fallback written, and every
   one of them was unreachable, because the fallback was chosen on `logoUrl ==
   null` alone. A URL that is present and dead is not null, so the `<img>`
   rendered and the browser drew its own broken-image glyph over the design. The
   fallback has to be driven by the LOAD, not by the presence of a string.

   Failure is tracked as the URL that failed rather than a boolean, so pointing
   the same component at a new logo retries it instead of staying broken.
   ═══════════════════════════════════════════════════════════════════════════ */

export interface OrgLogoProps {
  /** The logo URL. Null, empty, or a URL that fails to load renders the monogram. */
  src?: string | null;
  /** Org name. Supplies the monogram and, unless `alt` is given, the alt text. */
  name?: string | null;
  /** Alt text for the image. Defaults to `name`. The monogram is always aria-hidden. */
  alt?: string;
  /** Class for the `<img>`. */
  className?: string;
  /**
   * Class for the monogram `<span>`. Deliberately NOT defaulted to `className`:
   * an image class carries `object-fit` and sizing that is wrong on a letter,
   * and most callers want the monogram to inherit its container instead.
   */
  fallbackClassName?: string;
  /**
   * What to render instead of the image. `undefined` (the default) renders the
   * monogram; anything else replaces it, and `null` renders nothing at all.
   *
   * Callers differ on this and the difference is real: the map pin wants the
   * two-letter initials it already computes, and the knowledge-hub infobox wants
   * the slot to collapse rather than show a letter under a heading.
   */
  fallback?: React.ReactNode;
  /** Inline style for the `<img>`. */
  style?: React.CSSProperties;
  /**
   * Inline style for the fallback. Separate from `style` for the same reason as
   * `fallbackClassName`: `object-fit` and a percentage box are image geometry
   * and squash a letter when they leak onto it.
   */
  fallbackStyle?: React.CSSProperties;
  /**
   * Called once with the URL that failed. For callers whose surrounding copy
   * makes a claim about the logo: the settings row said "Logo set" in green
   * over a dead image, which is how an org never finds out their logo died.
   */
  onLoadError?: (src: string) => void;
  'data-testid'?: string;
}

/**
 * First CHARACTER of the name, uppercased, or `?` when there is no name.
 *
 * `Array.from` rather than `charAt(0)`: the latter returns half a surrogate
 * pair, so an org whose name starts with an emoji or a non-BMP script renders a
 * replacement box instead of a letter.
 */
export function orgMonogram(name?: string | null): string {
  const first = Array.from((name ?? '').trim())[0];
  return first ? first.toLocaleUpperCase() : '?';
}

export function OrgLogo({
  src,
  name,
  alt,
  className,
  fallbackClassName,
  fallback,
  style,
  fallbackStyle,
  onLoadError,
  'data-testid': testId,
}: OrgLogoProps) {
  // The URL that failed, not a boolean: a component pointed at a new logo must
  // try it, and a boolean would keep showing the monogram for the rest of its life.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const trimmed = src?.trim();
  const showImage = Boolean(trimmed) && trimmed !== failedSrc;

  if (showImage) {
    return (
      <img
        src={trimmed}
        alt={alt ?? name ?? ''}
        className={className}
        style={style}
        data-testid={testId}
        onError={() => {
          setFailedSrc(trimmed ?? null);
          if (trimmed) onLoadError?.(trimmed);
        }}
      />
    );
  }

  // `undefined` means "no opinion, use the monogram". An explicit null is an
  // opinion: render nothing.
  if (fallback === null) return null;

  return (
    <span
      className={fallbackClassName}
      style={fallbackStyle}
      data-testid={testId}
      aria-hidden="true"
    >
      {fallback ?? orgMonogram(name)}
    </span>
  );
}
