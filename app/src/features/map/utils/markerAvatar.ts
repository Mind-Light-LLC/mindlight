import { buildCategoryIconSvg, CATEGORY_ICON_NODES, type IconNode } from './categoryIconMarks';

const MIND_LIGHT_FAVICON = '/favicon.svg';

const SKIP_WORDS = new Set(['the', 'a', 'an', 'of', 'and', '&']);

/** Coin thickness (px) and the number of stacked metallic discs that render it.
 * 4px reads slim but still minted; the 5 discs sit 1px apart so no gaps show at
 * the rest tilt. Faces translate to +-half the thickness — keep them in sync. */
const COIN_THICKNESS_PX = 4;
const COIN_EDGE_LAYERS = 5;
const COIN_FACE_Z = (COIN_THICKNESS_PX / 2).toFixed(2);

/** 1–2 letter initials. Retained for non-marker surfaces (cards, lists). */
export function getNonprofitInitials(name: string | null | undefined): string {
  const cleaned = (name || 'Org')
    .replace(/[&]/g, ' ')
    .replace(/[^\w\s]/g, ' ')
    .trim();
  const words = cleaned.split(/\s+/).filter((w) => w && !SKIP_WORDS.has(w.toLowerCase()));
  if (words.length === 0) return 'OR';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function isMindLightFaviconUrl(url: string | null | undefined): boolean {
  if (!url) return true;
  return url.includes('favicon.svg') || url.endsWith('/favicon.svg');
}

/**
 * Marker faces are the org's uploaded logo, otherwise the primary-category icon.
 * Returns true when there is no real org logo, so we should show the category
 * icon face. There is no initials or text-tag fallback for markers.
 */
export function shouldUseCategoryFaceForMarker(options: {
  hasUploadedLogo: boolean;
  logoUrl: string | null;
  name: string | null | undefined;
}): boolean {
  if (!options.hasUploadedLogo) return true;
  if (isMindLightFaviconUrl(options.logoUrl)) return true;
  if ((options.name || '').toLowerCase().includes('mind light')) return true;
  return false;
}

/** Darker than this reads as a mark against the coin's near-white face. */
const INK_LUMINANCE_MAX = 200;

/**
 * Below this share of visible ink, the logo would render as an effectively blank disc.
 * Deliberately low: a wordmark is mostly background by area, so anything higher throws away
 * perfectly legible logos.
 */
const MIN_VISIBLE_INK_RATIO = 0.04;

/** Too few opaque pixels to judge. Keep the logo rather than guess against it. */
const MIN_SAMPLED_PIXELS = 8;

/**
 * True when a loaded logo would be invisible on the coin's near-white face.
 *
 * This used to ask "is the image mostly white", counting any pixel brighter than 215 and
 * swapping in the category icon once 62% of the image qualified. That measures the wrong
 * thing. A logo on a solid white background, which is most PNGs and every JPEG, is mostly
 * white BY AREA while its actual mark is dark and perfectly legible, so real logos were being
 * discarded. Transparency was already skipped, so the bug only bit logos whose background was
 * painted rather than alpha.
 *
 * The question that actually matters is whether any visible ink survives. A mark is kept when
 * even a small fraction of its opaque pixels are dark enough to read; it is swapped only when
 * there is essentially nothing to see, which is the white-on-transparent case the check was
 * built for.
 */
export function isLogoInvisibleOnLightFace(img: HTMLImageElement): boolean {
  try {
    const size = 20;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);

    let ink = 0;
    let sampled = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 40) continue; // transparent: not part of the mark
      sampled++;
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (lum <= INK_LUMINANCE_MAX) ink++;
    }

    if (sampled <= MIN_SAMPLED_PIXELS) return false;
    return ink / sampled < MIN_VISIBLE_INK_RATIO;
  } catch {
    return false;
  }
}

export interface MarkerCoinStyles {
  coin: string;
  coinFace: string;
  coinFront: string;
  coinBack: string;
  coinEdge: string;
  coinIcon: string;
  coinGlint: string;
}

export interface MountMarkerAvatarOptions {
  host: HTMLElement;
  logoUrl: string | null;
  name: string | null | undefined;
  categoryColor: string;
  /** Primary-category icon node (the no-logo face). */
  categoryIconNode: IconNode;
  hasUploadedLogo: boolean;
  styles: MarkerCoinStyles;
}

function appendCategoryIcon(
  face: HTMLElement,
  node: IconNode,
  color: string,
  iconClass: string,
): void {
  const svg = buildCategoryIconSvg(node, color);
  svg.classList.add(iconClass);
  face.appendChild(svg);
}

function appendGlint(face: HTMLElement, glintClass: string): void {
  const glint = document.createElement('span');
  glint.className = glintClass;
  glint.setAttribute('aria-hidden', 'true');
  face.appendChild(glint);
}

/** Org logo img with the shared validity fallbacks (load error, or nothing visible to render). */
function appendLogoImage(face: HTMLElement, logoUrl: string, onUnusable: () => void): void {
  const img = document.createElement('img');
  img.src = logoUrl;
  img.alt = '';
  img.loading = 'lazy';
  img.decoding = 'async';
  img.onerror = onUnusable;
  img.onload = () => {
    if (isLogoInvisibleOnLightFace(img)) onUnusable();
  };
  face.appendChild(img);
}

/**
 * Rebuild signature for a mounted marker: every input that feeds either coin
 * face. Existing markers are only repositioned, never re-faced, so when ANY
 * face input changes this string must change too (useDiscoveryIncrementalMarkers
 * tears the pin down and rebuilds it). Extend this alongside any new input to
 * the front (logo / category icon) or the back (logo vs gold medallion).
 */
export function markerAvatarSignature(inputs: {
  logoUrl: string | null;
  category: string | null | undefined;
  name: string | null | undefined;
  hasUploadedLogo: boolean;
}): string {
  return [
    inputs.logoUrl ?? '',
    inputs.category ?? '',
    inputs.name ?? '',
    inputs.hasUploadedLogo ? 'logo-back' : 'medallion-back',
  ].join('|');
}

/**
 * Map pin avatar — a 3D coin. Front face is the org logo when one is uploaded,
 * otherwise the primary-category icon. The back face repeats the org logo when
 * one exists (the coin reads as the org from both sides); orgs without a logo
 * keep the gold Mind Light medallion back. A stacked metallic edge gives the
 * coin real thickness; the inner coin tilts at rest and makes a single settled
 * half-turn on hover (CSS) — no continuous spin.
 */
export function mountMarkerAvatar({
  host,
  logoUrl,
  name,
  categoryColor,
  categoryIconNode,
  hasUploadedLogo,
  styles,
}: MountMarkerAvatarOptions): void {
  const coin = document.createElement('div');
  coin.className = styles.coin;

  // Minted edge: a short stack of metallic discs that reads as coin thickness.
  for (let i = 0; i < COIN_EDGE_LAYERS; i += 1) {
    const z = -COIN_THICKNESS_PX / 2 + (COIN_THICKNESS_PX * i) / (COIN_EDGE_LAYERS - 1);
    const edge = document.createElement('div');
    edge.className = styles.coinEdge;
    edge.style.transform = `translateZ(${z.toFixed(2)}px)`;
    coin.appendChild(edge);
  }

  const useCategoryFace = shouldUseCategoryFaceForMarker({ hasUploadedLogo, logoUrl, name });

  // Back face: the org logo again when one is usable, otherwise the gold Mind
  // Light medallion. The logo back reuses the front-face styling on purpose so
  // both sides read as the org; if the shared logo proves unusable it falls
  // back to the medallion while the front falls back to the category icon.
  const back = document.createElement('div');
  back.style.transform = `rotateY(180deg) translateZ(${COIN_FACE_Z}px)`;
  const applyMedallionBack = () => {
    back.className = `${styles.coinFace} ${styles.coinBack}`;
    back.querySelector('img')?.remove();
    if (!back.querySelector('svg')) {
      appendCategoryIcon(
        back,
        CATEGORY_ICON_NODES['Mind Light Film'],
        'rgba(74, 55, 5, 0.85)',
        styles.coinIcon,
      );
    }
  };
  if (useCategoryFace) {
    applyMedallionBack();
  } else {
    back.className = `${styles.coinFace} ${styles.coinFront}`;
    appendLogoImage(back, logoUrl ?? MIND_LIGHT_FAVICON, applyMedallionBack);
  }
  appendGlint(back, styles.coinGlint);
  coin.appendChild(back);

  // Front face: org logo if real, otherwise the category icon.
  const front = document.createElement('div');
  front.className = `${styles.coinFace} ${styles.coinFront}`;
  front.style.transform = `translateZ(${COIN_FACE_Z}px)`;

  if (useCategoryFace) {
    appendCategoryIcon(front, categoryIconNode, categoryColor, styles.coinIcon);
  } else {
    appendLogoImage(front, logoUrl ?? MIND_LIGHT_FAVICON, () => {
      front.querySelector('img')?.remove();
      if (!front.querySelector('svg')) {
        appendCategoryIcon(front, categoryIconNode, categoryColor, styles.coinIcon);
      }
    });
  }

  appendGlint(front, styles.coinGlint);
  coin.appendChild(front);

  host.appendChild(coin);
}

/** "+N" badge label for a cluster face. Null below 1 so singletons stay a plain pin. */
export function clusterBadgeLabel(extraCount: number): string | null {
  if (!Number.isFinite(extraCount) || extraCount < 1) return null;
  if (extraCount > 99) return '99+';
  return `+${Math.floor(extraCount)}`;
}

export interface MountClusterFaceOptions {
  host: HTMLElement;
  /** Dominant member's logo (highest-priority org in the cluster). */
  logoUrl: string | null;
  /** Dominant member's name (drives the logo-vs-category decision). */
  name: string | null | undefined;
  /** Face tint; pass a neutral tone when the cluster spans multiple categories. */
  faceColor: string;
  /** Dominant member's category icon (the no-logo face). */
  categoryIconNode: IconNode;
  hasUploadedLogo: boolean;
  /** Members beyond the displayed face (cluster size minus one). */
  extraCount: number;
  /**
   * Category composition ring: color + member share per segment, largest first.
   * This is what keeps a group from going anonymous: the face shows the
   * dominant member, the ring shows what the members DO (founder direction
   * 2026-08-18, after a 300-org flood turned nearly every cluster
   * mixed-category and therefore neutral).
   */
  ringSegments?: { color: string; share: number }[];
  styles: MarkerCoinStyles & {
    markerCluster: string;
    markerClusterBadge: string;
    markerClusterRing: string;
  };
}

/**
 * conic-gradient stops for the composition ring. Pure so it is testable: shares
 * are normalized to the fraction they cover of the full turn, in order, so a
 * cluster that is 60% education renders 60% of the ring in education's color.
 * Returns null when there is nothing meaningful to draw (zero or one segment
 * covering everything is the plain single-category case).
 */
export function clusterRingGradient(
  segments: { color: string; share: number }[] | undefined,
): string | null {
  const usable = (segments ?? []).filter((s) => s.share > 0 && !!s.color);
  if (usable.length <= 1) return null;
  const total = usable.reduce((sum, s) => sum + s.share, 0);
  if (total <= 0) return null;
  const stops: string[] = [];
  let cursor = 0;
  for (const segment of usable) {
    const start = (cursor / total) * 360;
    cursor += segment.share;
    const end = (cursor / total) * 360;
    stops.push(`${segment.color} ${start.toFixed(1)}deg ${end.toFixed(1)}deg`);
  }
  return `conic-gradient(${stops.join(', ')})`;
}

/**
 * Cluster pin face: the dominant member's coin (logo or category icon) plus a
 * "+N" badge for the rest. Live on interactive canvases via
 * `useDiscoveryClusterMarkers` since `DISCOVERY_CLUSTERING_ENABLED` flipped on
 * (2026-08-12). The badge is the future tap target for spiderfy (Phase 2).
 */
export function mountClusterFaceAvatar({
  host,
  logoUrl,
  name,
  faceColor,
  categoryIconNode,
  hasUploadedLogo,
  extraCount,
  ringSegments,
  styles,
}: MountClusterFaceOptions): void {
  host.classList.add(styles.markerCluster);
  mountMarkerAvatar({
    host,
    logoUrl,
    name,
    categoryColor: faceColor,
    categoryIconNode,
    hasUploadedLogo,
    styles,
  });

  const gradient = clusterRingGradient(ringSegments);
  if (gradient) {
    const ring = document.createElement('span');
    ring.className = styles.markerClusterRing;
    ring.style.background = gradient;
    ring.setAttribute('aria-hidden', 'true');
    host.appendChild(ring);
  }

  const label = clusterBadgeLabel(extraCount);
  if (!label) return;
  const badge = document.createElement('span');
  badge.className = styles.markerClusterBadge;
  badge.textContent = label;
  badge.setAttribute('aria-hidden', 'true');
  host.appendChild(badge);
}

/**
 * The network count badge on a hub pin.
 *
 * Sits next to `mountClusterFaceAvatar` because badge mounting already lives
 * here, and because the two badges must keep agreeing about where a count sits
 * on a pin. They differ only in what they claim: a cluster badge is about
 * DISTANCE and dissolves as you zoom, this one is about BELONGING and is true
 * at every zoom.
 *
 * Extracted from `useDiscoveryIncrementalMarkers` when adding it pushed that
 * file from 291 to 302 effective lines and the lint ratchet caught it. Fixed by
 * moving rather than by raising the number.
 *
 * No-op at zero, so a non-hub pin is never given an empty badge element.
 */
export function mountNetworkBadge(params: {
  markerEl: HTMLElement;
  count: number;
  name?: string | null;
  /**
   * Injected, matching every other function in this module: the util stays
   * agnostic of which CSS module it decorates, and the caller owns the class
   * map. Reading a module-scoped `styles` here would have been the odd one out.
   */
  styles: Readonly<Record<string, string>>;
}): void {
  const { markerEl, count, name, styles } = params;
  if (!Number.isFinite(count) || count <= 0) return;

  const badge = document.createElement('span');
  badge.className = styles.markerNetworkBadge;
  badge.textContent = String(count);
  // Hidden from the accessibility tree because the count is already in the
  // marker's own label below; announcing it twice is noise, not information.
  badge.setAttribute('aria-hidden', 'true');
  markerEl.appendChild(badge);

  markerEl.setAttribute('aria-label', `Open ${name || 'this organization'}, ${count} locations`);
}
