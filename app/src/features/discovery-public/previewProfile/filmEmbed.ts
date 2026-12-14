/**
 * One film link, resolved: which host it is, how to embed it, and whether a
 * poster still exists for it.
 *
 * This exists because `youTubeId` was the only resolver the profile had, so a
 * Vimeo link pasted into the film field resolved to null and the profile
 * silently rendered no film at all: not an error, not a warning, just a control
 * that never appeared. Vimeo is the second host nonprofits actually use, and
 * the CSP already allows it (`frame-src ... https://player.vimeo.com`, see
 * CloudFront response headers and index.html), so nothing but this resolver was in the way.
 *
 * **Embed hosts are `www.youtube.com` and `player.vimeo.com`, and they have to
 * be.** The hero used to point at `www.youtube-nocookie.com` as a privacy
 * measure; that host is absent from `frame-src`, so every play click was
 * blocked by our own policy and the only trace was a console line. The privacy
 * intent survives in the thing that carries it: nothing loads until a person
 * clicks play.
 *
 * **Vimeo has no poster still here, on purpose.** Vimeo's thumbnail requires a
 * round trip to `vimeo.com/api`, which `connect-src` does not allow, and the
 * third-party thumbnail proxies that work around that are not dependencies this
 * profile should take. A Vimeo film therefore renders its play control over the
 * organization's own plate rather than over a frame of the film.
 */

export type FilmProvider = 'youtube' | 'vimeo';

export interface FilmEmbed {
  provider: FilmProvider;
  /** The host's own id for the film. */
  id: string;
  /** The iframe src, autoplay on, built only when a person clicks play. */
  embedUrl: string;
  /** A poster still, when the host gives us one without a round trip. */
  thumbnailUrl: string | null;
  /** What the play control announces. */
  providerLabel: string;
}

const YOUTUBE =
  /(?:youtube\.com\/.*[?&]v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/|youtube\.com\/live\/)([\w-]{11})/;
/**
 * Vimeo ids are bare digits. The `/video/` form is the player url, the
 * `channels|groups|showcase/...` forms are how a film is linked from a
 * collection page, and a bare `vimeo.com/123456789` is what the share button
 * copies. An unlisted film carries a second hash segment
 * (`vimeo.com/123456789/abcdef0123`) which the player needs, so it is captured
 * too rather than dropped.
 */
const VIMEO =
  /vimeo\.com\/(?:video\/|channels\/[\w-]+\/|groups\/[\w-]+\/videos\/|showcase\/\d+\/video\/)?(\d{6,})(?:[/?#]([\da-f]{6,}))?/i;

/**
 * Resolve a pasted link. Returns null for anything that is not a film we can
 * embed, which is what the caller renders as "no film" rather than as an error.
 */
export function resolveFilmEmbed(url?: string | null): FilmEmbed | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  const yt = trimmed.match(YOUTUBE);
  if (yt) {
    return {
      provider: 'youtube',
      id: yt[1],
      embedUrl: `https://www.youtube.com/embed/${yt[1]}?autoplay=1&rel=0&modestbranding=1`,
      thumbnailUrl: `https://img.youtube.com/vi/${yt[1]}/hqdefault.jpg`,
      providerLabel: 'YouTube',
    };
  }

  const vimeo = trimmed.match(VIMEO);
  if (vimeo) {
    const hash = vimeo[2] ? `&h=${vimeo[2]}` : '';
    return {
      provider: 'vimeo',
      id: vimeo[1],
      embedUrl: `https://player.vimeo.com/video/${vimeo[1]}?autoplay=1&title=0&byline=0&portrait=0${hash}`,
      thumbnailUrl: null,
      providerLabel: 'Vimeo',
    };
  }

  return null;
}

/**
 * Whether a pasted string will produce a film, for the editor's inline check.
 * Deliberately the same function the profile renders from: an editor told "that
 * link works" and a visitor shown no film would be the original bug wearing a
 * green tick.
 */
export function isEmbeddableFilmUrl(url?: string | null): boolean {
  return resolveFilmEmbed(url) !== null;
}

/** The poster still for a film link, or null when the host does not offer one. */
export function filmThumbnail(url?: string | null): string | null {
  return resolveFilmEmbed(url)?.thumbnailUrl ?? null;
}
